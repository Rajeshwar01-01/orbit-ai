import { useCallback, useEffect, useRef, useState } from "react";
import { decodeVoiceFile, openMicrophone, voiceNote } from "../lib/voiceAudio";
import { runLocalLanguageModel } from "../lib/languageModels";

interface Recognition {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type VoiceWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
type CaptureMode = "dictate" | "note";
type Session = { controller: AbortController; mode: CaptureMode; microphone?: Awaited<ReturnType<typeof openMicrophone>>; timer?: ReturnType<typeof setTimeout> };

function micError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") return "Allow microphone access in your browser settings, then try again.";
    if (error.name === "NotFoundError" || error.name === "NotReadableError") return "The microphone is missing or busy. Check your input device and close other recording apps.";
  }
  return error instanceof Error ? error.message : "Orbit could not use the microphone.";
}

export function useVoice(options: { language: string; onTranscript: (text: string) => void; onError: (text: string) => void; onRecording?: (file: File) => void }) {
  const callbacks = useRef(options);
  callbacks.current = options;
  const [phase, setPhase] = useState<"idle" | "requesting" | "dictate" | "note" | "processing" | "browser">("idle");
  const [status, setStatus] = useState("");
  const current = useRef<Session | null>(null);
  const native = useRef<Recognition | null>(null);
  const Constructor = (window as VoiceWindow).SpeechRecognition ?? (window as VoiceWindow).webkitSpeechRecognition;
  const reset = () => { setPhase("idle"); setStatus(""); };
  const cancel = useCallback(() => {
    const session = current.current;
    current.current = null;
    if (session) {
      clearTimeout(session.timer);
      session.controller.abort();
      session.microphone?.close();
    }
    const recognition = native.current;
    native.current = null;
    if (recognition) {
      recognition.onend = recognition.onerror = recognition.onresult = null;
      recognition.abort();
    }
  }, []);
  useEffect(() => cancel, [cancel]);
  const stop = useCallback(() => { cancel(); reset(); }, [cancel]);

  async function transcribe(session: Session, samples: Float32Array<ArrayBuffer>) {
    const signal = session.controller.signal;
    if (!samples.some(value => Math.abs(value) >= 0.008)) throw new Error("No speech was detected. Check your microphone level and try again.");
    const result = await runLocalLanguageModel({ kind: "speech", samples, language: callbacks.current.language }, signal, setStatus);
    signal.throwIfAborted();
    if (!result.trim()) throw new Error("No speech was detected. Try saying a short sentence clearly.");
    callbacks.current.onTranscript(result);
  }

  async function finish(session: Session) {
    const microphone = session.microphone;
    if (current.current !== session || !microphone) return;
    session.microphone = undefined;
    clearTimeout(session.timer);
    setPhase("processing");
    setStatus(session.mode === "dictate" ? "Preparing your recording…" : "Saving your WAV voice note…");
    try {
      const samples = await microphone.samples();
      if (session.mode === "note") callbacks.current.onRecording?.(voiceNote(samples));
      else await transcribe(session, samples);
    } catch (error) {
      if (!session.controller.signal.aborted) callbacks.current.onError(micError(error));
    } finally {
      microphone.close();
      if (current.current === session) { current.current = null; reset(); }
    }
  }

  async function record(mode: CaptureMode) {
    if (native.current) return;
    if (current.current) {
      if (current.current.mode === mode) await finish(current.current);
      return;
    }
    const session = { controller: new AbortController(), mode } as Session;
    current.current = session;
    setPhase("requesting");
    setStatus("Waiting for microphone access…");
    try {
      session.microphone = await openMicrophone(session.controller.signal);
      session.controller.signal.throwIfAborted();
      setPhase(mode);
      setStatus(mode === "dictate" ? "Recording speech. Select Stop and transcribe when finished." : "Recording a voice note…");
      session.timer = setTimeout(() => void finish(session), mode === "dictate" ? 60000 : 150000);
    } catch (error) {
      if (current.current === session) { current.current = null; reset(); callbacks.current.onError(micError(error)); }
    }
  }

  async function importAudio(file: File) {
    if (current.current || native.current) return;
    if (file.size > 24 * 1024 * 1024) { callbacks.current.onError("Choose an audio clip under 24 MB."); return; }
    const session: Session = { controller: new AbortController(), mode: "dictate" };
    current.current = session;
    setPhase("processing");
    setStatus("Opening your audio clip…");
    try {
      const samples = await decodeVoiceFile(file);
      session.controller.signal.throwIfAborted();
      await transcribe(session, samples);
    } catch (error) {
      if (!session.controller.signal.aborted) callbacks.current.onError(error instanceof DOMException ? "This browser could not read the audio file. Try a PCM WAV clip." : micError(error));
    } finally {
      if (current.current === session) { current.current = null; reset(); }
    }
  }

  function browserDictation() {
    if (native.current) { stop(); return; }
    if (!Constructor || current.current) return;
    const recognition = new Constructor();
    native.current = recognition;
    const language = callbacks.current.language;
    recognition.lang = language === "auto" ? navigator.language : language === "jw" ? "jv" : language;
    const ended = () => {
      if (native.current !== recognition) return;
      native.current = null;
      reset();
    };
    recognition.onresult = ({ results }) => {
      if (native.current !== recognition) return;
      const text = Array.from(results, result => result[0]?.transcript).filter(Boolean).join(" ").trim();
      if (text) callbacks.current.onTranscript(text);
    };
    recognition.onend = ended;
    recognition.onerror = ({ error }) => {
      if (native.current !== recognition) return;
      ended();
      if (error === "aborted") return;
      callbacks.current.onError(error === "not-allowed" ? "Allow microphone access in your browser settings, then try again."
        : error === "no-speech" ? "No speech was detected. Try speaking closer to the microphone."
        : "Browser dictation is unavailable for this language or device. Try on-device dictation or import an audio clip.");
    };
    try {
      recognition.start();
      setPhase("browser");
      setStatus("Listening with browser dictation…");
    } catch { ended(); callbacks.current.onError("Browser dictation could not start. Try on-device dictation."); }
  }

  return { phase, status, active: phase !== "idle", stop, record, importAudio, browserDictation, browserSupported: !!Constructor };
}
