import type { Workspace } from "../src/types";
import { defaultState } from "../src/lib/storage";
import { validateTheme } from "../src/lib/themes";
import { normalizeModel, normalizeThinking } from "../src/lib/models";
import { RequestError } from "./errors";
import { normalizeAssets } from "../src/lib/files";

export function cleanWorkspace(input: Workspace): Workspace {
  if (!input || !Array.isArray(input.conversations) || !Array.isArray(input.customThemes)) throw new RequestError(400, "The workspace data is invalid.");
  const defaults = defaultState().settings;
  const settings = input.settings;
  if (!settings) throw new RequestError(400, "The workspace settings are invalid.");
  if (input.conversations.length > 500 || input.customThemes.length > 80) throw new RequestError(413, "Export older chats or themes to stay within the sync limit.");
  const timestamp = (value: number) => Number.isSafeInteger(value) && value > 0 && value < 8_640_000_000_000_000 ? value : Date.now();
  const display = (value: unknown, max: number) => typeof value === "string" ? value.slice(0, max) : "";
  const conversations: Workspace["conversations"] = input.conversations.map(chat => {
    if (!chat?.id || !Array.isArray(chat.messages)) throw new RequestError(400, "A conversation is invalid.");
    return { id: display(chat.id, 80), title: display(chat.title, 80) || "Conversation", project: display(chat.project, 60).trim() || undefined, updatedAt: timestamp(chat.updatedAt),
      messages: chat.messages.map(message => {
        if (!message?.id || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") throw new RequestError(400, "A conversation message is invalid.");
        return { id: display(message.id, 80), role: message.role, content: display(message.content, 60000), timestamp: timestamp(message.timestamp),
          sources: Array.isArray(message.sources) ? message.sources.filter(s => typeof s?.url === "string" && s.url.startsWith("https://en.wikipedia.org/")).slice(0, 5).map(s => ({ url: display(s.url, 500), title: display(s.title, 200), extract: display(s.extract, 3000) })) : undefined,
          debug: message.debug && ["demo", "live"].includes(message.debug.mode) ? {
            model: display(message.debug.model, 80), mode: message.debug.mode, latency: Number(message.debug.latency) || 0, wikipedia: !!message.debug.wikipedia,
            tools: Number(message.debug.tools) || 0, provider: message.debug.provider === "openai" ? "openai" : message.debug.provider === "gemini" ? "gemini" : undefined,
          } : undefined,
          note: display(message.note, 300) || undefined, error: message.error === true,
          assets: normalizeAssets(message.assets)?.filter(file => file.location === "cloud"),
          mode: message.mode === "image" || message.mode === "document" ? message.mode : undefined,
        };
      }),
    };
  });
  return {
    conversations,
    activeId: display(input.activeId, 80), themeId: display(input.themeId, 80),
    customThemes: input.customThemes.map(theme => {
      try { return { ...validateTheme(theme), id: display(theme.id, 80) || crypto.randomUUID() }; }
      catch { throw new RequestError(400, "A saved theme is invalid."); }
    }),
    settings: {
      model: normalizeModel(settings.model),
      thinking: normalizeThinking(settings.thinking),
      maxTokens: Number.isFinite(settings.maxTokens) ? Math.max(256, Math.min(Math.floor(settings.maxTokens), 8192)) : defaults.maxTokens,
      system: display(settings.system, 10000) || defaults.system, grounding: settings.grounding !== false, developer: settings.developer === true, demo: settings.demo !== false,
    },
  };
}
