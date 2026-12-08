export type Model = "gemini-3.5-flash-lite" | "gemini-3.8-flash";
export type ThinkingLevel = "low" | "medium" | "high";
export type Provider = "gemini" | "openai";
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
}
export interface Conversation {
  id: string;
  title: string;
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
export type Panel = "themes" | "developer" | "account" | "plans" | null;

export type CreditAction = "pro" | "free" | "topup";
export type CreditEntry = { at: number; label: string; amount: number };
export type Workspace = Pick<AppState, "conversations" | "activeId" | "customThemes" | "themeId"> & {
  settings: Omit<Settings, "apiKey">;
};
export interface AccountView {
  email: string;
  verified: true;
  admin: boolean;
  providers: Provider[];
  credits: Credits;
  ledger: CreditEntry[];
  revision: number;
  workspace: Workspace | null;
}
