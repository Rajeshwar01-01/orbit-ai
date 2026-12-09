import { useEffect, useRef } from "react";
import {
  Mic,
  Square,
  Send,
  Globe2,
  BookOpen,
  Sun,
  ChevronDown,
  AudioLines,
  Plus,
  Paperclip,
  ImagePlus,
  FileText,
  Cloud,
  X,
  Languages,
} from "lucide-react";
import type { AssetRef, ReplyMode, Settings } from "../types";
import { useVoice } from "../hooks/useVoice";
import { modelNames } from "../lib/models";
import { fileAccept } from "../lib/files";
import { speechLanguages } from "../lib/languages";
import { LanguageSelect } from "./LanguageSelect";

interface Props {
  value: string;
  onChange: (s: string) => void;
  onSend: (s: string) => void;
  onStop: () => void;
  busy: boolean;
  settings: Settings;
  onModel: (s: Settings["model"]) => void;
  onGrounding: () => void;
  onDeveloper: () => void;
  onError: (s: string) => void;
  files: AssetRef[];
  uploading: boolean;
  mode: ReplyMode;
  onMode: (mode: ReplyMode) => void;
  onAttach: (files: File[]) => void;
  onRemove: (id: string) => void;
  onLibrary: () => void;
  libraryName: string;
  speechLanguage: string;
  onSpeechLanguage: (value: string) => void;
  onTranslator: () => void;
  empty: boolean;
  openAI?: boolean;
}
export function Composer(p: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const hasInput = !!p.value.trim() || p.files.length > 0;
  const voice = useVoice({
    language: p.speechLanguage,
    onTranscript: text => p.onChange(`${p.value}${p.value && !/\s$/.test(p.value) ? " " : ""}${text}`.slice(0, 12000)),
    onError: p.onError,
    onRecording: file => p.onAttach([file]),
  });
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = `${Math.min(input.current.scrollHeight, 160)}px`;
    }
  }, [p.value]);
  useEffect(() => {
    if (p.busy) voice.stop();
  }, [p.busy, voice.stop]);
  const send = () => {
    if (hasInput && !p.busy && !p.uploading && !voice.active) {
      p.onSend(p.value);
    }
  };
  return (
    <div className="composer-area">
      <div className="quick-actions" aria-label="Quick actions">
        <button
          onClick={() => {
            p.onChange("Search Wikipedia for ");
            input.current?.focus();
          }}
        >
          <Globe2 size={14} /> Search Wikipedia
        </button>
        <button
          onClick={() => {
            p.onChange("Explain ");
            input.current?.focus();
          }}
        >
          <BookOpen size={14} /> Explain a concept
        </button>
        <button onClick={() => p.onSend("Daily summary")} disabled={p.busy || p.uploading || voice.active || p.mode !== "chat" || !!p.files.length}>
          <Sun size={14} /> Daily summary
        </button>
        <button type="button" onClick={p.onTranslator} disabled={voice.active}><Languages size={15} /> Translator</button>
      </div>
      <form
        className={`composer ${voice.active ? "listening" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input ref={fileInput} type="file" accept={fileAccept} multiple hidden aria-label="Select attachment files" onChange={event => {
          p.onAttach(Array.from(event.target.files ?? []));
          event.target.value = "";
        }} />
        {!!p.files.length && <div className="orbit-draft-files" aria-label="Attached files">{p.files.map(file => <span key={file.id} title={file.name}>
          <FileText size={14} aria-hidden="true" /> <span>{file.name}</span>
          <button type="button" className="icon-button" aria-label={`Remove ${file.name}`} disabled={p.uploading} onClick={() => p.onRemove(file.id)}><X size={14} /></button>
        </span>)}</div>}
        {!!p.files.length && <span className="orbit-attachment-note">Orbit sends attached files to the active AI provider with your message.</span>}
        {p.uploading && <span className="orbit-upload-status" role="status">Saving attachments…</span>}
        {voice.status && <div className="orbit-voice-status"><span className="orbit-upload-status" role="status">{voice.status}</span><button className="text-link" type="button" onClick={voice.stop}>Cancel</button></div>}
        <label className="sr-only" htmlFor="message-input">
          Message Orbit
        </label>
        <textarea
          id="message-input"
          ref={input}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          placeholder={
            voice.phase === "dictate"
              ? "Speak your message, then stop to transcribe it"
              : p.mode === "image" ? "Describe the image you want"
              : p.mode === "document" ? "Describe the document or CSV you want"
              : p.empty
                ? "What’s on your mind?"
                : "Keep the conversation going…"
          }
          rows={1}
          maxLength={12000}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="orbit-create-tools" role="group" aria-label="Files and creation tools">
          <button type="button" disabled={p.busy || p.uploading} onClick={() => fileInput.current?.click()} title="Attach from this device"><Paperclip size={16} /> <span>Attach files</span></button>
          <button type="button" onClick={p.onLibrary}><Cloud size={17} /> <span>{p.libraryName}</span></button>
          <button type="button" aria-pressed={p.mode === "image"} disabled={p.busy} onClick={() => { p.onMode(p.mode === "image" ? "chat" : "image"); input.current?.focus(); }}><ImagePlus size={17} /> <span>Generate image</span></button>
          <button type="button" aria-pressed={p.mode === "document"} disabled={p.busy} title="Create a Markdown, text, or CSV file" onClick={() => { p.onMode(p.mode === "document" ? "chat" : "document"); input.current?.focus(); }}><FileText size={16} /> <span>Create file</span></button>
        </div>
        <div className="orbit-speech-settings">
          <LanguageSelect label="Speech language" codes={speechLanguages} value={p.speechLanguage} onChange={p.onSpeechLanguage} detect disabled={voice.active} />
        </div>
        <div className="composer-bottom">
          <div className="composer-options">
            <button
              type="button"
              className={`icon-button grounding-button ${p.settings.grounding ? "enabled" : ""}`}
              title={
                p.settings.grounding
                  ? "Wikipedia grounding enabled"
                  : "Enable Wikipedia grounding"
              }
              aria-label="Wikipedia grounding"
              aria-pressed={p.settings.grounding}
              onClick={p.onGrounding}
            >
              <Globe2 size={18} />
            </button>
            <span className="composer-divider" />
            {p.openAI ? <button type="button" className="composer-demo" onClick={p.onDeveloper}>OpenAI</button> : <label className="model-picker">
              <span className="sr-only">Model</span>
              <select
                aria-label="Chat model"
                value={p.settings.model}
                onChange={(e) => p.onModel(e.target.value as Settings["model"])}
              >
                {Object.entries(modelNames).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
              </select>
              <ChevronDown size={13} />
            </label>}
            {p.settings.demo && (
              <button type="button" className="composer-demo" onClick={p.onDeveloper}>Connect AI</button>
            )}
          </div>
          <div className="send-options">
            <button
              type="button"
              className={`icon-button mic-button orbit-microphone ${voice.phase === "dictate" ? "recording" : ""}`}
              aria-label={voice.phase === "dictate" ? "Stop and transcribe" : "Dictate"}
              title="Transcribe speech on this device. First use downloads the speech model."
              onClick={() => void voice.record("dictate")}
              disabled={p.busy || (voice.active && voice.phase !== "dictate")}
            >
              {voice.phase === "dictate" ? <Square size={16} /> : <Mic size={19} />}
              <span>{voice.phase === "dictate" ? "Transcribe" : "Dictate"}</span>
            </button>
            <button
              type="button"
              className={`icon-button mic-button orbit-microphone ${voice.phase === "note" ? "recording" : ""}`}
              aria-label={voice.phase === "note" ? "Stop recording" : "Record audio"}
              title="Attach a WAV voice note of up to two and a half minutes"
              onClick={() => void voice.record("note")}
              disabled={p.busy || p.uploading || (voice.active && voice.phase !== "note")}
            >
              {voice.phase === "note" ? <Square size={16} /> : <AudioLines size={19} />}
              <span>{voice.phase === "note" ? "Stop recording" : "Record audio"}</span>
            </button>
            {p.busy ? (
              <button
                type="button"
                className="send-button"
                aria-label="Stop response"
                onClick={p.onStop}
              >
                <Square size={16} fill="currentColor" />
              </button>
            ) : (
              <button
                className="send-button"
                type="submit"
                disabled={!hasInput || p.uploading || voice.active}
                aria-label="Send message"
              >
                <Send size={18} />
              </button>
            )}
          </div>
        </div>
      </form>
      <div className="composer-footnote">
        <span>
          Orbit can make mistakes. Stay curious, double-check the important
          things.
        </span>
        <span className="keyboard-hint">
          <Plus size={10} /> Shift + Enter for a new line
        </span>
      </div>
    </div>
  );
}
