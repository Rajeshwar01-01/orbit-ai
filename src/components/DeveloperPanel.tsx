import { useState, type ReactNode } from "react";
import {
  Zap,
  BrainCircuit,
  Globe2,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  Trash2,
  FlaskConical,
  Info,
} from "lucide-react";
import type { Settings } from "../types";
import { ADVANCED_MODEL, modelNames, STANDARD_MODEL } from "../lib/models";

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={`toggle ${checked ? "on" : ""}`}
    >
      <span />
    </button>
  );
}

export function DeveloperPanel({
  settings: s,
  onChange,
  onNotice,
  accountControls,
  openAI,
  onAccount,
}: {
  settings: Settings;
  onChange: (p: Partial<Settings>) => void;
  onNotice: (s: string) => void;
  accountControls?: ReactNode;
  openAI?: boolean;
  onAccount?: () => void;
}) {
  const [key, setKey] = useState(s.apiKey);
  const [showKey, setShowKey] = useState(false);
  return (
    <div className="drawer-content developer-panel">
      <div className="developer-intro">
        <div className="dev-icon">
          <FlaskConical size={21} />
        </div>
        <div>
          <strong>Your assistant. Your rules.</strong>
          <p>Fine-tune what’s under the hood.</p>
        </div>
      </div>
      {!accountControls && onAccount && <div className="account-callout"><KeyRound size={18} /><div><strong>Connect an AI provider</strong><p>Sign in to verify a Gemini or OpenAI API key.</p><button className="text-link" onClick={onAccount}>Open Orbit account</button></div></div>}
      {accountControls ?? <div className="setting-row">
        <div>
          <strong>Demo mode</strong>
          <p>Simulated answers. Live Wikipedia.</p>
        </div>
        <Toggle
          checked={s.demo || !s.apiKey}
          label="Demo mode"
          onChange={() => {
            if (!s.apiKey) {
              onNotice(
                "Add and save a Gemini API key below to enable live mode.",
              );
              return;
            }
            onChange({ demo: !s.demo });
          }}
        />
      </div>}
      <div className="panel-divider" />
      {openAI ? <p className="field-help">OpenAI uses the configured OpenAI model.</p> : <>
      <label className="field-label">Gemini model</label>
      <div className="model-options">
        {(
          [
            {
              id: STANDARD_MODEL,
              icon: Zap,
              name: modelNames[STANDARD_MODEL],
              description: "Fast, versatile, everyday thinking",
              cost: "1 credit",
            },
            {
              id: ADVANCED_MODEL,
              icon: BrainCircuit,
              name: modelNames[ADVANCED_MODEL],
              description: "Deeper reasoning for complex tasks",
              cost: "3 credits",
            },
          ] as const
        ).map(({ icon: Icon, ...m }) => (
          <button
            key={m.id}
            className={s.model === m.id ? "selected" : ""}
            onClick={() => onChange({ model: m.id })}
          >
            <Icon size={19} />
            <div>
              <strong>{m.name}</strong>
              <span>{m.description}</span>
            </div>
            <span className="model-cost">{m.cost}</span>
            <span className="radio-dot" />
          </button>
        ))}
      </div>
      <label className="field-label" htmlFor="thinking-level">Gemini thinking level</label>
      <select id="thinking-level" className="field" value={s.thinking} onChange={e => onChange({ thinking: e.target.value as Settings["thinking"] })}>
        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
      </select></>}
      <div className="slider-field">
        <label htmlFor="max-tokens">
          Max output tokens <output>{s.maxTokens.toLocaleString()}</output>
        </label>
        <input
          id="max-tokens"
          type="range"
          min="256"
          max="8192"
          step="256"
          value={s.maxTokens}
          onChange={(e) => onChange({ maxTokens: Number(e.target.value) })}
        />
        <div>
          <span>256</span>
          <span>8,192</span>
        </div>
      </div>
      <label className="field-label" htmlFor="system-instructions">
        System instructions <span>PERSONA</span>
      </label>
      <textarea
        className="field instructions-field"
        id="system-instructions"
        value={s.system}
        maxLength={10000}
        onChange={(e) => onChange({ system: e.target.value })}
        placeholder="Tell Orbit how to think, write, and help…"
      />
      <p className="field-help">
        Overrides the default persona on the next live message.
      </p>
      <div className="setting-row grounding-setting">
        <div className="setting-icon">
          <Globe2 size={19} />
          <div>
            <strong>Knowledge grounding</strong>
            <p>Automatically look up Wikipedia sources.</p>
          </div>
        </div>
        <Toggle
          checked={s.grounding}
          label="Knowledge grounding"
          onChange={() => onChange({ grounding: !s.grounding })}
        />
      </div>
      {!accountControls && <><div className="panel-divider" />
      <div className="byok-heading">
        <KeyRound size={17} />
        <h3>Bring your own key</h3>
        <span className="small-badge">BYOK</span>
      </div>
      <p className="panel-description">
        Connect directly to Gemini and skip Orbit’s credit limits. Your Google
        API quota still applies.
      </p>
      <label className="field-label" htmlFor="api-key">
        Gemini API key
      </label>
      <div className="key-input">
        <input
          id="api-key"
          className="field"
          type={showKey ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          value={key}
          placeholder="Paste your Gemini API key"
          onChange={(e) => setKey(e.target.value)}
        />
        <button
          className="icon-button"
          aria-label={showKey ? "Hide API key" : "Show API key"}
          onClick={() => setShowKey(!showKey)}
        >
          {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      <div className="two-buttons">
        <button
          className="primary-button"
          disabled={!key.trim()}
          onClick={() => {
            if (key.trim().length < 15 || /\s/.test(key.trim())) {
              onNotice(
                "That key looks incomplete. Paste the full Gemini API key.",
              );
              return;
            }
            onChange({ apiKey: key.trim(), demo: false });
            onNotice("Key saved locally. Live Gemini mode is now enabled.");
          }}
        >
          <Check size={15} /> Save key & connect
        </button>
        <button
          className="secondary-button icon-only"
          aria-label="Remove API key"
          disabled={!s.apiKey}
          onClick={() => {
            setKey("");
            onChange({ apiKey: "", demo: true });
            onNotice("API key removed. Demo mode is enabled.");
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <p className="field-help">
        <Info size={13} /> Stored in this browser’s localStorage. Your key is
        sent only to Google’s Gemini API.
      </p>
      <a
        className="text-link"
        href="https://aistudio.google.com/apikey"
        target="_blank"
        rel="noopener noreferrer"
      >
        Get a key from Google AI Studio
      </a></>}
      <div className="inspector-note">
        <span className="code-brackets">&lt;/&gt;</span>
        <p>
          <strong>Look a little closer.</strong> Developer mode adds an Inspect
          button under each assistant response, with latency, model, and tool
          activity.
        </p>
      </div>
    </div>
  );
}
