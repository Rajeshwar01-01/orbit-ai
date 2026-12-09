import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Copy,
  Check,
  Volume2,
  VolumeX,
  Code2,
  Globe2,
  RotateCcw,
  AlertCircle,
  ChevronDown,
  ExternalLink,
} from "lucide-react";
import type { Message } from "../types";
import { OrbitMark } from "./Brand";
import { MessageAsset } from "./Files";

interface Props {
  message: Message;
  streaming: boolean;
  status: string;
  developer: boolean;
  onError: (s: string) => void;
  onRetry?: () => void;
}
export function MessageCard({
  message: m,
  streaming,
  status,
  developer,
  onError,
  onRetry,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [debug, setDebug] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(
    () => () => {
      if (speaking && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
    },
    [speaking],
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopied(true);
    } catch {
      onError(
        "Clipboard access is unavailable. Select and copy the response text.",
      );
    }
  };
  const speak = () => {
    if (!("speechSynthesis" in window)) {
      onError("Text-to-speech is not available in this browser.");
      return;
    }
    if (speaking) {
      speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      m.content
        .replace(/```[\s\S]*?```/g, " Code example omitted. ")
        .replace(/[#*`_>]/g, ""),
    );
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    utterance.onstart = () => setSpeaking(true);
    speechSynthesis.speak(utterance);
    setSpeaking(true);
  };
  const time = new Date(m.timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <article className={`message ${m.role} animate-enter`}>
      <div
        className={`message-avatar ${m.role === "assistant" ? "bot-avatar" : ""}`}
      >
        {m.role === "assistant" ? <OrbitMark /> : "Y"}
      </div>
      <div className="message-body">
        <div className="message-meta">
          <strong>{m.role === "assistant" ? "Orbit" : "You"}</strong>
          {m.role === "assistant" && (
            <span className="message-mode">
              {streaming ? "WORKING" : m.debug?.mode === "live" ? m.debug.provider === "openai" ? "OPENAI" : "GEMINI" : "DEMO"}
            </span>
          )}
          <time dateTime={new Date(m.timestamp).toISOString()}>{time}</time>
        </div>
        <div className={`message-bubble ${m.error ? "message-error" : ""}`}>
          {m.error && <AlertCircle size={18} />}
          {streaming && !m.content ? (
            <div className="thinking">
              <span />
              <span />
              <span />
              <em>{status}</em>
            </div>
          ) : (
            <div className={`markdown ${streaming ? "is-streaming" : ""}`}>
                  <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                skipHtml
                components={{
                  img: ({ alt }) => <span>{alt || "Image reference"}</span>,
                  a: ({ children, href }) => (
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {children}
                    </a>
                  ),
                }}
              >
                {m.content}
              </ReactMarkdown>
            </div>
          )}
        </div>
        {!!m.assets?.length && <div className="orbit-message-files">{m.assets.map(file => <MessageAsset key={file.id} file={file} onError={onError} />)}</div>}
        {!!m.sources?.length && (
          <div className="source-list">
            {m.sources.map((s) => (
              <a
                className="source-badge"
                key={s.url}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="wiki-letter">W</span>
                <span>
                  Wikipedia Source <strong>{s.title}</strong>
                </span>
                <ExternalLink size={12} />
              </a>
            ))}
          </div>
        )}
        {m.note && (
          <div className="message-note">
            <AlertCircle size={13} /> {m.note}
          </div>
        )}
        {!streaming && m.content && (
          <div className="message-actions">
            <button
              onClick={copy}
              aria-label={copied ? "Copied message" : "Copy message"}
              title="Copy message"
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied && <span>Copied</span>}
            </button>
            {m.role === "assistant" && !m.error && (
              <button
                onClick={speak}
                aria-label="Speak response"
                aria-pressed={speaking}
                title={speaking ? "Stop speaking" : "Speak response"}
              >
                {speaking ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>{speaking ? "Stop speaking" : "Speak response"}</span>
              </button>
            )}
            {onRetry && (
              <button
                onClick={onRetry}
                title="Try again"
                aria-label="Retry response"
              >
                <RotateCcw size={15} />
                {m.error && <span>Try again</span>}
              </button>
            )}
            {developer && m.debug && (
              <button
                className={debug ? "selected" : ""}
                onClick={() => setDebug(!debug)}
                aria-expanded={debug}
              >
                <Code2 size={15} />
                <span>Inspect</span>
                <ChevronDown size={12} />
              </button>
            )}
          </div>
        )}
        {developer && debug && m.debug && (
          <div className="debug-inspector">
            <div>
              <span>Latency</span>
              <strong>{m.debug.latency.toLocaleString()} ms</strong>
            </div>
            <div>
              <span>Active model</span>
              <code>{m.debug.model}</code>
            </div>
            <div>
              <span>
                <Globe2 size={12} /> Wikipedia triggered
              </span>
              <strong>{m.debug.wikipedia ? "Yes" : "No"}</strong>
            </div>
            <div>
              <span>Tool calls</span>
              <strong>{m.debug.tools}</strong>
            </div>
            <div>
              <span>Response mode</span>
              <strong>
                {m.debug.mode === "demo" ? "Simulated demo" : m.debug.provider === "openai" ? "OpenAI API" : "Gemini API"}
              </strong>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
