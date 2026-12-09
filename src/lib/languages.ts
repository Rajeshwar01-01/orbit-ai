const display = new Intl.DisplayNames(["en"], { type: "language" });
const names: Record<string, string> = { jw: "Javanese", ns: "Northern Sotho", zh: "Chinese (Simplified)", "zh-Hant": "Chinese (Traditional)" };
export const languageName = (code: string) => names[code] ?? display.of(code) ?? code;
const sort = (codes: string) => codes.split(" ").sort((a, b) => languageName(a).localeCompare(languageName(b)));

// Match the language tokens in the Whisper Tiny and M2M100 model revisions in orbit-language-worker.js.
export const speechLanguages = sort("af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu haw ha he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh");
export const localTranslationLanguages = sort("af am ar ast az ba be bg bn br bs ca ceb cs cy da de el en es et fa ff fi fr fy ga gd gl gu ha he hi hr ht hu hy id ig ilo is it ja jv ka kk km kn ko lb lg ln lo lt lv mg mk ml mn mr ms my ne nl no ns oc or pa pl ps pt ro ru sd si sk sl so sq sr ss su sv sw ta th tl tn tr uk ur uz vi wo xh yi yo zh zu");
export const browserTranslationLanguages = sort("ar bg bn cs da de el en es fi fr hi hr hu id it he ja kn ko lt mr nl no pl pt ro ru sk sl sv ta te th tr uk vi zh zh-Hant");
export const translationLanguages = [...new Set([...localTranslationLanguages, ...browserTranslationLanguages])]
  .sort((a, b) => languageName(a).localeCompare(languageName(b)));

export type LanguagePreferences = { speech: string; source: string; target: string; engine: "browser" | "local" | "gemini" };
const preferencesKey = "orbit.languages.v1";

export function loadLanguages(): LanguagePreferences {
  const browser = navigator.language?.toLowerCase().split("-")[0] ?? "en";
  const defaults: LanguagePreferences = {
    speech: speechLanguages.includes(browser) ? browser : "auto",
    source: translationLanguages.includes(browser) ? browser : "en",
    target: browser === "en" ? "hi" : "en",
    engine: "browser",
  };
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}") as Partial<LanguagePreferences>;
    return {
      speech: saved.speech === "auto" || speechLanguages.includes(saved.speech ?? "") ? saved.speech! : defaults.speech,
      source: translationLanguages.includes(saved.source ?? "") ? saved.source! : defaults.source,
      target: translationLanguages.includes(saved.target ?? "") ? saved.target! : defaults.target,
      engine: saved.engine === "local" || saved.engine === "gemini" ? saved.engine : defaults.engine,
    };
  } catch { return defaults; }
}

export function saveLanguages(preferences: LanguagePreferences) {
  try { localStorage.setItem(preferencesKey, JSON.stringify(preferences)); }
  catch { /* The current session can still use the selected languages. */ }
}
