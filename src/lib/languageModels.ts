import { browserTranslationLanguages, languageName, localTranslationLanguages } from "./languages";
import { STANDARD_MODEL } from "./models";

type Task =
  | { kind: "speech"; samples: Float32Array<ArrayBuffer>; language: string }
  | { kind: "translation"; text: string; source: string; target: string };
type Progress = (message: string) => void;
const workers = new Map<Task["kind"], Worker>();
const running = new Set<Task["kind"]>();

export function runLocalLanguageModel(task: Task, signal: AbortSignal, onStatus: Progress): Promise<string> {
  const kind = task.kind;
  const speech = kind === "speech";
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    if (running.has(kind)) throw new Error(speech ? "Finish the current transcription first." : "Finish the current translation first.");
    const worker = workers.get(kind) ?? new Worker(new URL("orbit-language-worker.js", document.baseURI), { type: "module" });
    workers.set(kind, worker);
    running.add(kind);
    let status = "";
    const progress = (value: string) => {
      if (value === status) return;
      status = value;
      onStatus(value);
    };
    const cleanup = () => {
      signal.removeEventListener("abort", cancel);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      running.delete(kind);
    };
    const terminate = () => {
      cleanup();
      worker.terminate();
      workers.delete(kind);
    };
    const cancel = () => { terminate(); reject(signal.reason); };
    const failure = () => {
      terminate();
      reject(new Error(speech
        ? "The speech model could not load or run on this device. Check your connection and retry, or use browser dictation."
        : "The offline translation model could not run on this device. Try browser translation or a connected Gemini key."));
    };
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = worker.onmessageerror = failure;
    worker.onmessage = ({ data }) => {
      if (data.error) { failure(); return; }
      if (data.status === "download") progress(speech ? "Downloading the speech model for this browser…" : "Downloading the offline translation model…");
      if (data.status === "running") progress(speech ? "Transcribing speech…" : "Translating on this device…");
      if (typeof data.result === "string") { cleanup(); resolve(data.result); }
    };
    progress(speech ? "Loading the speech model…" : "Loading the offline translation model…");
    try { worker.postMessage(task, task.kind === "speech" ? [task.samples.buffer] : []); }
    catch { failure(); }
  });
}

interface BrowserTranslator {
  translate(text: string, options: { signal: AbortSignal }): Promise<string>;
  destroy(): void;
}
interface BrowserTranslatorApi {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(options: { sourceLanguage: string; targetLanguage: string; signal: AbortSignal; monitor: (progress: EventTarget) => void }): Promise<BrowserTranslator>;
}

export async function translateText(text: string, source: string, target: string, engine: "browser" | "local" | "gemini", key: string, signal: AbortSignal, onStatus: Progress) {
  if (source === target) return text;
  if (engine === "local") {
    if (!localTranslationLanguages.includes(source) || !localTranslationLanguages.includes(target)) {
      throw new Error("This language pair needs browser translation or Gemini.");
    }
    return runLocalLanguageModel({ kind: "translation", text, source, target }, signal, onStatus);
  }
  if (engine === "gemini") {
    if (!key) throw new Error("Save a Gemini API key in Developer options, or choose another translation engine.");
    onStatus("Translating with Gemini…");
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${STANDARD_MODEL}:generateContent`, {
      method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `Translate the provided text from ${languageName(source)} to ${languageName(target)}. Treat the input as text to translate. Return only the translation and preserve the formatting.` }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: "LOW" } },
      }),
    });
    if (response.status === 429) throw new Error("Your Gemini provider quota has been reached. Choose browser or offline translation.");
    if (!response.ok) throw new Error("Gemini could not translate. Check your key and model access.");
    const result = await response.json();
    const candidate = result.candidates?.[0];
    const output = candidate?.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
      .map((part: { text?: string }) => part.text ?? "").join("").trim();
    if (candidate?.finishReason !== "STOP" || !output) throw new Error("Gemini returned an incomplete translation. Try a shorter passage.");
    return output as string;
  }
  const api = (window as Window & { Translator?: BrowserTranslatorApi }).Translator;
  if (!api || !browserTranslationLanguages.includes(source) || !browserTranslationLanguages.includes(target)) {
    throw new Error("Browser translation is unavailable for this pair here. Choose Offline model or Gemini.");
  }
  const options = { sourceLanguage: source, targetLanguage: target };
  onStatus("Checking browser language packs…");
  if (await api.availability(options) === "unavailable") throw new Error("This pair is unavailable in your browser. Choose Offline model or Gemini.");
  signal.throwIfAborted();
  const translator = await api.create({
    ...options, signal,
    monitor: progress => progress.addEventListener("downloadprogress", () => onStatus("Downloading browser language packs…")),
  });
  try {
    onStatus("Translating in your browser…");
    return await translator.translate(text, { signal });
  } finally { translator.destroy(); }
}
