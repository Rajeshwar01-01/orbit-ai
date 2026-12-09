export type Model = "gemini-3.5-flash-lite" | "gemini-3.8-flash";
export type ThinkingLevel = "low" | "medium" | "high";
export type Provider = "gemini" | "openai";
export type ReplyMode = "chat" | "image" | "document";
export interface AssetRef {
  id: string;
  name: string;
  mime: string;
  size: number;
  location: "browser" | "cloud";
}
export interface AssetData {
  name: string;
  mime: string;
  data: string;
}
export type Radius = "sharp" | "rounded" | "pill";
export interface Theme {
  id: string;
  name: string;
  background: string;
  surface: string;
  accent: string;
  userBubble: string;
  botBubble: string;
  radius: Radius;
}
export interface Settings {
  model: Model;
  thinking: ThinkingLevel;
  maxTokens: number;
  system: string;
  grounding: boolean;
  apiKey: string;
  developer: boolean;
  demo: boolean;
}
export interface WikiSource {
  title: string;
  extract: string;
  url: string;
  description?: string;
}
export interface DebugInfo {
  latency: number;
  model: string;
  wikipedia: boolean;
  mode: "demo" | "live";
  tools: number;
  provider?: Provider;
}
export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  sources?: WikiSource[];
  debug?: DebugInfo;
  error?: boolean;
  note?: string;
  assets?: AssetRef[];
  mode?: ReplyMode;
}
export interface Conversation {
  id: string;
  title: string;
  project?: string;
  messages: Message[];
  updatedAt: number;
}
export interface Credits {
  date: string;
  daily: number;
  extra: number;
  pro: boolean;
}
export interface AppState {
  version: 1;
  conversations: Conversation[];
  activeId: string;
  settings: Settings;
  credits: Credits;
  customThemes: Theme[];
  themeId: string;
}
export type Panel = "themes" | "developer" | "account" | "files" | "translator" | null;

export type CreditAction = "pro" | "free" | "topup";
export type CreditEntry = { at: number; label: string; amount: number };
export type Workspace = Pick<AppState, "conversations" | "activeId" | "customThemes" | "themeId"> & {
  settings: Omit<Settings, "apiKey">;
};
export interface AccountView {
  email: string;
  authMode?: "chatgpt";
  verified: true;
  admin: boolean;
  providers: Provider[];
  hostedGemini?: boolean;
  credits: Credits;
  ledger: CreditEntry[];
  revision: number;
  workspace: Workspace | null;
}
