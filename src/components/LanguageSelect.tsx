import { languageName } from "../lib/languages";

export function LanguageSelect({ label, value, codes, onChange, detect = false, disabled = false }: {
  label: string;
  value: string;
  codes: string[];
  onChange: (value: string) => void;
  detect?: boolean;
  disabled?: boolean;
}) {
  return <label className="orbit-language-choice">
    <span>{label}</span>
    <select className="field" value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
      {detect && <option value="auto">Detect automatically</option>}
      {codes.map(code => <option key={code} value={code}>{languageName(code)}</option>)}
    </select>
  </label>;
}
