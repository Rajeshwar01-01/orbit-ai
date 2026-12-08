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
} from "lucide-react";
import type { Settings } from "../types";
import { useVoice } from "../hooks/useVoice";
import { modelNames } from "../lib/models";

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
  canVoice: boolean;
  onUpgrade: () => void;
  empty: boolean;
  openAI?: boolean;
}
export function Composer(p: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const voice = useVoice(
    (text) => p.onChange(`${p.value}${p.value ? " " : ""}${text}`),
    p.onError,
  );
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
    if (p.value.trim() && !p.busy) {
      voice.stop();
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
        <button onClick={() => p.onSend("Daily summary")} disabled={p.busy}>
          <Sun size={14} /> Daily summary
        </button>
      </div>
      <form
        className={`composer ${voice.listening ? "listening" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label className="sr-only" htmlFor="message-input">
          Message Orbit
        </label>
        <textarea
          id="message-input"
          ref={input}
          value={p.value}
          onChange={(e) => p.onChange(e.target.value)}
          placeholder={
            voice.listening
              ? "Listening… speak your mind"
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
              <span className="composer-demo" onClick={p.onDeveloper}>
                Demo
              </span>
            )}
          </div>
          <div className="send-options">
            <button
              type="button"
              className={`icon-button mic-button ${voice.listening ? "recording" : ""}`}
              aria-label={voice.listening ? "Stop listening" : "Voice input"}
              title={
                voice.supported
                  ? "Voice input"
                  : "Voice input requires Chrome or Edge"
              }
              onClick={() => {
                if (!p.canVoice) p.onUpgrade();
                else voice.toggle();
              }}
              disabled={p.busy}
            >
              {voice.listening ? <AudioLines size={20} /> : <Mic size={19} />}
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
                disabled={!p.value.trim()}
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
