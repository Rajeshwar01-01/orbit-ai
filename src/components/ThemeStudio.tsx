import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Upload,
  LockKeyhole,
  Palette,
  Trash2,
  Sparkles,
} from "lucide-react";
import type { Radius, Theme } from "../types";
import { builtInThemes, foreground, validateTheme } from "../lib/themes";
import { OrbitMark } from "./Brand";

interface Props {
  active: Theme;
  custom: Theme[];
  pro: boolean;
  onSelect: (t: Theme) => void;
  onPreview: (t: Theme) => void;
  onSave: (t: Theme) => void;
  onDelete: (id: string) => void;
  onError: (s: string) => void;
  onUpgrade: () => void;
}
const colors: {
  key: "background" | "surface" | "accent" | "userBubble" | "botBubble";
  label: string;
}[] = [
  { key: "background", label: "Background" },
  { key: "surface", label: "Surface" },
  { key: "accent", label: "Accent" },
  { key: "userBubble", label: "User bubble" },
  { key: "botBubble", label: "Bot bubble" },
];
export function ThemeStudio(p: Props) {
  const [draft, setDraft] = useState<Theme>({
    ...p.active,
    name: "My custom theme",
  });
  const [tab, setTab] = useState<"design" | "code">("design");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const update = (patch: Partial<Theme>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    p.onPreview(next);
  };
  const exportCode = () => {
    const { id: _id, ...theme } = draft;
    return JSON.stringify(theme, null, 2);
  };
  const copyCode = async () => {
    const value = exportCode();
    setCode(value);
    setTab("code");
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      p.onError("Select the theme code below to copy it.");
    }
  };
  const importCode = (value: string) => {
    try {
      const theme = validateTheme(JSON.parse(value));
      setDraft(theme);
      p.onSave(theme);
      p.onError("Theme imported and applied.");
      setTab("design");
    } catch (e) {
      p.onError(
        e instanceof Error ? e.message : "Could not import that theme.",
      );
    }
  };
  const select = (t: Theme, locked: boolean) => {
    if (locked) {
      p.onUpgrade();
      return;
    }
    p.onSelect(t);
    setDraft({ ...t, name: "My custom theme" });
  };
  return (
    <div className="drawer-content theme-studio">
      <div className="section-kicker">
        <Palette size={15} /> SET THE MOOD
      </div>
      <p className="panel-description">
        A space that feels like you. Choose a look, or make something entirely
        your own.
      </p>
      <div className="theme-grid">
        {builtInThemes.map((t, i) => (
          <button
            key={t.id}
            className={`theme-preset ${p.active.id === t.id ? "chosen" : ""}`}
            onClick={() => select(t, i > 1 && !p.pro)}
          >
            <span
              className="theme-thumbnail"
              style={{ background: t.background }}
            >
              <span style={{ background: t.surface }} />
              <i style={{ background: t.userBubble }} />
              <b style={{ background: t.accent }} />
              {p.active.id === t.id && (
                <span
                  className="theme-check"
                  style={{ background: t.accent, color: foreground(t.accent) }}
                >
                  <Check size={13} />
                </span>
              )}
            </span>
            <span className="preset-name">
              {t.name}
              {i > 1 && !p.pro && <LockKeyhole size={12} />}
            </span>
          </button>
        ))}
      </div>
      {!!p.custom.length && (
        <div className="saved-themes">
          <h3>Your saved themes</h3>
          {p.custom.map((t) => (
            <div className="saved-theme" key={t.id}>
              <button onClick={() => select(t, false)}>
                <span style={{ background: t.accent }} />
                {t.name}
                {p.active.id === t.id && <Check size={14} />}
              </button>
              <button
                className="icon-button"
                onClick={() => p.onDelete(t.id)}
                aria-label={`Delete theme ${t.name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="panel-divider" />
      <div className="studio-tabs">
        <button
          className={tab === "design" ? "selected" : ""}
          onClick={() => setTab("design")}
        >
          Custom design
        </button>
        <button
          className={tab === "code" ? "selected" : ""}
          onClick={() => {
            setCode(exportCode());
            setTab("code");
          }}
        >
          Import / export
        </button>
      </div>
      {tab === "design" ? (
        <>
          <div
            className="theme-preview"
            style={{
              background: draft.background,
              color: foreground(draft.background),
            }}
          >
            <div>
              <OrbitMark />
              <span>YOUR LIVE PREVIEW</span>
              <Sparkles size={13} />
            </div>
            <p
              style={{
                background: draft.userBubble,
                color: foreground(draft.userBubble),
                borderRadius:
                  draft.radius === "sharp"
                    ? 3
                    : draft.radius === "pill"
                      ? 26
                      : 12,
              }}
            >
              Make it feel like me.
            </p>
            <p
              style={{
                background: draft.botBubble,
                color: foreground(draft.botBubble),
                borderRadius:
                  draft.radius === "sharp"
                    ? 3
                    : draft.radius === "pill"
                      ? 26
                      : 12,
              }}
            >
              A little color goes a long way.{" "}
              <span style={{ color: draft.accent }}>Let’s create.</span>
            </p>
          </div>
          <label className="field-label">
            Theme name
            <input
              className="field"
              value={draft.name}
              maxLength={40}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Give your theme a name"
            />
          </label>
          <div className="color-fields">
            {colors.map(({ key, label }) => (
              <label className="color-row" key={key}>
                <span>{label}</span>
                <div>
                  <span>{draft[key].toUpperCase()}</span>
                  <input
                    type="color"
                    aria-label={`${label} color`}
                    value={draft[key]}
                    onChange={(e) => update({ [key]: e.target.value })}
                  />
                </div>
              </label>
            ))}
          </div>
          <label className="field-label">Bubble shape</label>
          <div className="segmented">
            {(["sharp", "rounded", "pill"] as Radius[]).map((r) => (
              <button
                className={draft.radius === r ? "selected" : ""}
                key={r}
                onClick={() => update({ radius: r })}
              >
                <span className={`radius-icon ${r}`} />
                {r[0].toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
          <button
            className="primary-button full-width save-theme"
            onClick={() => {
              try {
                const t = validateTheme(draft);
                p.onSave(t);
                setDraft(t);
                p.onError("Custom theme saved to this browser.");
              } catch (e) {
                p.onError((e as Error).message);
              }
            }}
          >
            <Check size={16} /> Save custom theme
          </button>
          <p className="field-help centered">
            Color changes preview live. Save to keep your custom design.
          </p>
        </>
      ) : (
        <div className="theme-code">
          <label className="field-label" htmlFor="theme-code">
            Portable theme code
          </label>
          <textarea
            id="theme-code"
            className="field code-field"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck={false}
          />
          <div className="two-buttons">
            <button className="secondary-button" onClick={copyCode}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copied" : "Copy design"}
            </button>
            <button className="primary-button" onClick={() => importCode(code)}>
              <Download size={15} /> Import code
            </button>
          </div>
          <label className="file-upload">
            <Upload size={16} /> Import a .json file
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 20000) {
                  p.onError("Theme files must be smaller than 20 KB.");
                  return;
                }
                try {
                  importCode(await file.text());
                } catch {
                  p.onError("Could not read the theme file.");
                }
                e.target.value = "";
              }}
            />
          </label>
          <p className="field-help">
            Share this code with a friend, or bring a favorite look to another
            browser. Imported themes are saved automatically.
          </p>
        </div>
      )}
    </div>
  );
}
