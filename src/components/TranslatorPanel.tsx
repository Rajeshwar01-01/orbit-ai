import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, AudioLines, Clipboard, FileAudio, Languages, Square } from "lucide-react";
import { useVoice } from "../hooks/useVoice";
import { type LanguagePreferences, speechLanguages, translationLanguages } from "../lib/languages";
import { translateText } from "../lib/languageModels";
import { LanguageSelect } from "./LanguageSelect";

export function TranslatorPanel({ initial, preferences, onPreferences, providerKey, onUse }: {
  initial: string;
  preferences: LanguagePreferences;
  onPreferences: (values: Partial<LanguagePreferences>) => void;
  providerKey: string;
  onUse: (text: string) => void;
}) {
  const [text, setText] = useState(initial);
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const pending = useRef<AbortController | null>(null);
  const audioFile = useRef<HTMLInputElement>(null);
  const { source, target, engine } = preferences;
  const spoken = source === "jv" ? "jw" : source === "zh-Hant" ? "zh" : source;
  const recordingLanguage = speechLanguages.includes(spoken) ? spoken : "auto";
  const voice = useVoice({ language: recordingLanguage, onTranscript: value => {
    setText(current => [current.trim(), value].filter(Boolean).join("\n").slice(0, 12000));
    setOutput("");
    setError("");
  }, onError: setError });
  const translating = !!status;
  const busy = translating || voice.active;

  useEffect(() => () => pending.current?.abort(), []);

  function changeLanguage(values: Partial<LanguagePreferences>) {
    onPreferences(values);
    setError("");
    setOutput("");
    setStatus("");
  }

  async function translate() {
    if (pending.current || voice.active || !text.trim()) return;
    setError("");
    setOutput("");
    const controller = new AbortController();
    pending.current = controller;
    setStatus("Preparing translation…");
    try {
      const result = await translateText(text.trim(), source, target, engine, providerKey, controller.signal, setStatus);
      controller.signal.throwIfAborted();
      if (!result.trim()) throw new Error("The translation was empty. Try a shorter passage.");
      setOutput(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Translation failed. Try again.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setStatus("");
      }
    }
  }

  return <div className="drawer-content orbit-translator">
    <div className="orbit-translation-pair">
      <LanguageSelect label="Translate from" value={source} codes={translationLanguages} disabled={busy} onChange={source => changeLanguage({ source })} />
      <button type="button" className="icon-button orbit-swap" aria-label="Swap translation languages" disabled={busy} onClick={() => {
        if (output) setText(output);
        changeLanguage({ source: target, target: source });
      }}><ArrowLeftRight size={18} /></button>
      <LanguageSelect label="Translate to" value={target} codes={translationLanguages} disabled={busy} onChange={target => changeLanguage({ target })} />
    </div>
    <label className="orbit-language-choice"><span>Text to translate</span>
      <textarea className="field" value={text} lang={source} dir="auto" rows={5} maxLength={12000} disabled={translating} onChange={event => {
        setText(event.target.value); setOutput(""); setError("");
      }} placeholder="Type, paste, or record speech" />
    </label>
    <div className="orbit-translation-actions">
      <button className="secondary-button" type="button" disabled={translating || (voice.active && voice.phase !== "dictate")} onClick={() => {
        setError(""); void voice.record("dictate");
      }}>{voice.phase === "dictate" ? <Square size={16} /> : <AudioLines size={16} />}{voice.phase === "dictate" ? "Stop and transcribe" : "Speak"}</button>
      <button className="secondary-button" type="button" disabled={busy} onClick={() => audioFile.current?.click()}><FileAudio size={16} /> Import audio</button>
      <input ref={audioFile} hidden type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) { setError(""); void voice.importAudio(file); }
      }} />
      {voice.browserSupported && <button className="text-link" type="button" disabled={translating || (voice.active && voice.phase !== "browser")} onClick={() => {
        setError(""); voice.browserDictation();
      }}>{voice.phase === "browser" ? "Stop browser dictation" : "Use browser dictation"}</button>}
    </div>
    <p className="field-help">Speak in the source language. The first on-device transcription downloads about 45 MB. Review the transcript before translating.</p>
    <label className="orbit-language-choice"><span>Translation engine</span>
      <select className="field" value={engine} disabled={busy} onChange={event => changeLanguage({ engine: event.target.value as LanguagePreferences["engine"] })}>
        <option value="browser">Browser language packs</option>
        <option value="local">Offline model · 100 languages</option>
        <option value="gemini">Gemini · Personal API key</option>
      </select>
    </label>
    {engine === "local" && <p className="field-help">The first translation downloads about 640 MB. Text stays on this device.</p>}
    {engine === "gemini" && <p className="field-help">{providerKey ? "Submitted text goes to Google Gemini." : "Save a personal Gemini key in Developer options to use this engine."}</p>}
    <div className="orbit-translation-actions">
      <button type="button" className="primary-button" disabled={busy || !text.trim()} onClick={() => void translate()}><Languages size={17} /> Translate</button>
      {busy && <button type="button" className="secondary-button" onClick={() => { pending.current?.abort(); voice.stop(); }}>Cancel</button>}
    </div>
    {(status || voice.status) && <p className="field-help" role="status">{status || voice.status}</p>}
    {error && <p className="orbit-translation-error" role="alert">{error}</p>}
    {output && <>
      <label className="orbit-language-choice"><span>Translation</span>
        <textarea className="field" value={output} lang={target} dir="auto" readOnly rows={5} />
      </label>
      <div className="orbit-translation-actions">
        <button type="button" className="secondary-button" onClick={async () => {
          try { await navigator.clipboard.writeText(output); }
          catch { setError("Select the translation to copy it."); }
        }}><Clipboard size={16} /> Copy</button>
        <button type="button" className="primary-button" onClick={() => onUse(output)}>Use in chat</button>
      </div>
    </>}
  </div>;
}
