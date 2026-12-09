import type { AccountView, AppState, CreditEntry, Credits, Provider, Workspace } from "../types";
import type { AssistantRequest, AssistantResult } from "./assistant";
import { defaultState } from "./storage";
import { normalizeModel, normalizeThinking } from "./models";

export const providerName: Record<Provider, string> = { gemini: "Google Gemini", openai: "OpenAI" };
export type Balance = { credits: Credits; ledger: CreditEntry[] };

export class AccountError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function api<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method, credentials: "same-origin", signal,
    ...(data === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }),
  });
  const payload = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
  if (!response.ok || !payload) throw new AccountError(response.status, payload?.error || "This host offers the local Orbit demo. Verified accounts need the Orbit server.");
  return payload as T;
}

export function workspaceFrom(state: AppState): Workspace {
  const { model, thinking, maxTokens, system, grounding, developer, demo } = state.settings;
  return { conversations: state.conversations, activeId: state.activeId, themeId: state.themeId, customThemes: state.customThemes,
    settings: { model, thinking, maxTokens, system, grounding, developer, demo } };
}

export function accountState(account: AccountView): AppState {
  const defaults = defaultState();
  const conversations = account.workspace?.conversations.length ? account.workspace.conversations : defaults.conversations;
  const activeId = conversations.find(chat => chat.id === account.workspace?.activeId)?.id ?? conversations[0].id;
  const saved = account.workspace?.settings;
  return { ...defaults, ...account.workspace, conversations, activeId, credits: account.credits, settings: { ...defaults.settings, ...saved, model: normalizeModel(saved?.model), thinking: normalizeThinking(saved?.thinking), apiKey: "" } };
}

type StreamEvent = { type: "status" | "text"; value: string; replace?: boolean } | { type: "error"; message: string } | ({ type: "done"; result: AssistantResult } & Balance);

export async function runAccountChat(request: AssistantRequest, provider: Provider | "demo", assetIds: string[] = [], providerKey?: string): Promise<{ result: AssistantResult } & Balance> {
  const { messages, settings, signal, onStatus, onText } = request;
  const { model, thinking, maxTokens, system, grounding } = settings;
  const response = await fetch("/api/respond", {
    method: "POST", credentials: "same-origin", signal, headers: { "Content-Type": "application/json", ...(providerKey ? { "X-Orbit-Provider-Key": providerKey } : {}) },
    body: JSON.stringify({ provider, mode: request.mode, assetIds, messages: messages.slice(-40).map(({ role, content, error }) => ({ role, content: content.slice(0, 12000), error })), settings: { model, thinking, maxTokens, system, grounding } }),
  });
  if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("application/x-ndjson")) {
    const failure = await response.json().catch(() => ({}));
    throw new AccountError(response.status, failure.error || "Orbit could not start the reply.");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "", text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (buffer + value).split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as StreamEvent;
        if (event.type === "status") onStatus(event.value);
        else if (event.type === "text") {
          text = event.replace ? event.value : text + event.value;
          onText(text);
        } else if (event.type === "error") throw new Error(event.message);
        else if (event.type === "done") return event;
      }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  throw new Error("The connection closed before Orbit received a complete reply.");
}
