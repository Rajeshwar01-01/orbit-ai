import { env, pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js";

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
const models = {
  speech: ["automatic-speech-recognition", "Xenova/whisper-tiny", "5332fcc35e32a33b86612b9a57a89be7906102b1"],
  translation: ["translation", "Xenova/m2m100_418M", "9c374f0b7aca709787cea97b047bfbbd1559d177"],
};
const loaded = new Map();

async function getModel(kind) {
  if (!loaded.has(kind)) {
    const [task, name, revision] = models[kind];
    loaded.set(kind, pipeline(task, name, {
      revision,
      device: "wasm",
      dtype: "q8",
      progress_callback: ({ status }) => {
        if (status === "progress") self.postMessage({ status: "download" });
      },
    }).catch(error => {
      loaded.delete(kind);
      throw error;
    }));
  }
  return loaded.get(kind);
}

async function translate(model, text, source, target) {
  const blocks = text.split(/(\n+)/);
  const result = [];
  for (const block of blocks) {
    if (!block.trim()) { result.push(block); continue; }
    const parts = block.match(/.{1,350}(?:\s|$)|.{1,350}/gu) ?? [block];
    const translations = [];
    for (const part of parts) {
      const [output] = await model(part, { src_lang: source, tgt_lang: target, max_new_tokens: 420 });
      if (!output?.translation_text?.trim()) throw new Error("Empty translation");
      translations.push(output.translation_text);
    }
    result.push(translations.join(" "));
  }
  return result.join("").trim();
}

self.onmessage = async ({ data }) => {
  const { kind } = data;
  try {
    const model = await getModel(kind);
    self.postMessage({ status: "running" });
    if (kind === "speech") {
      const { text } = await model(data.samples, {
        ...(data.language === "auto" ? {} : { language: data.language }),
        task: "transcribe",
        chunk_length_s: 28,
        stride_length_s: 4,
      });
      self.postMessage({ result: text.trim() });
    } else {
      self.postMessage({ result: await translate(model, data.text, data.source, data.target) });
    }
  } catch (error) {
    console.error("Orbit local language model could not finish", error?.name ?? "Error");
    self.postMessage({ error: true });
  }
};
