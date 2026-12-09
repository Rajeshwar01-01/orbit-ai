import type { AppState, Credits, Conversation } from "../types";
import { validateTheme } from "./themes";
import { STANDARD_MODEL, normalizeModel, normalizeThinking } from "./models";

export const STORAGE_KEY = "orbit.workspace.v1";
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function freshConversation(): Conversation {
  return {
    id: crypto.randomUUID(),
    title: "New conversation",
    messages: [],
    updatedAt: Date.now(),
  };
}
export function rollover(credits: Credits, today = dayKey()): Credits {
  return credits.date === today
    ? credits
    : { ...credits, date: today, daily: 10 };
}
export function charge(
  credits: Credits,
  cost: number,
  byok: boolean,
): Credits | null {
  const c = rollover(credits);
  if (c.pro || byok) return c;
  if (c.daily + c.extra < cost) return null;
  const dailyCost = Math.min(c.daily, cost);
  return {
    ...c,
    daily: c.daily - dailyCost,
    extra: c.extra - (cost - dailyCost),
  };
}
export function defaultState(): AppState {
  const first = freshConversation();
  return {
    version: 1,
    conversations: [first],
    activeId: first.id,
    settings: {
      model: STANDARD_MODEL,
      thinking: "low",
      maxTokens: 2048,
      system:
        "You are Orbit, a thoughtful, clear, and friendly AI assistant. Use concise Markdown. Explain ideas with useful examples. Be honest about uncertainty and cite any provided Wikipedia sources.",
      grounding: true,
      apiKey: "",
      developer: false,
      demo: true,
    },
    credits: { date: dayKey(), daily: 10, extra: 0, pro: false },
    customThemes: [],
    themeId: "midnight",
  };
}
export function loadState(): AppState {
  const defaults = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 1) return defaults;
    const conversations: Conversation[] = Array.isArray(saved.conversations)
      ? saved.conversations
          .filter(
            (c: Conversation) =>
              c &&
              typeof c.id === "string" &&
              typeof c.title === "string" &&
              Array.isArray(c.messages),
          )
          .map((c: Conversation) => ({
            ...c,
            project: typeof c.project === "string" ? c.project.trim().slice(0, 60) || undefined : undefined,
            messages: c.messages.filter(
              (m) =>
                m &&
                typeof m.content === "string" &&
                ["user", "assistant"].includes(m.role),
            ),
          }))
      : [];
    const settings = { ...defaults.settings, ...saved.settings };
    settings.model = normalizeModel(settings.model);
    settings.thinking = normalizeThinking(settings.thinking);
    settings.maxTokens = Number.isFinite(settings.maxTokens)
      ? Math.min(8192, Math.max(256, settings.maxTokens))
      : 2048;
    settings.apiKey =
      typeof settings.apiKey === "string" ? settings.apiKey : "";
    settings.system =
      typeof settings.system === "string"
        ? settings.system.slice(0, 10000)
        : defaults.settings.system;
    for (const key of ["grounding", "developer", "demo"] as const)
      settings[key] =
        typeof settings[key] === "boolean"
          ? settings[key]
          : defaults.settings[key];
    const customThemes = Array.isArray(saved.customThemes)
      ? saved.customThemes.flatMap((t: unknown) => {
          try {
            const valid = validateTheme(t);
            return [
              {
                ...valid,
                id:
                  typeof (t as { id: string }).id === "string"
                    ? (t as { id: string }).id
                    : valid.id,
              },
            ];
          } catch {
            return [];
          }
        })
      : [];
    const credits = { ...defaults.credits, ...saved.credits };
    credits.daily = Number.isFinite(credits.daily)
      ? Math.min(10, Math.max(0, Math.floor(credits.daily)))
      : 10;
    credits.extra = Number.isFinite(credits.extra)
      ? Math.max(0, Math.floor(credits.extra))
      : 0;
    credits.pro = credits.pro === true;
    return {
      ...defaults,
      conversations: conversations.length
        ? conversations
        : defaults.conversations,
      activeId: conversations.some((c) => c.id === saved.activeId)
        ? saved.activeId
        : (conversations[0]?.id ?? defaults.activeId),
      settings,
      credits: rollover(credits),
      customThemes,
      themeId: typeof saved.themeId === "string" ? saved.themeId : "midnight",
    };
  } catch {
    return defaults;
  }
}
