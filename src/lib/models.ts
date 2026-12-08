import type { Model, ThinkingLevel } from "../types";

export const STANDARD_MODEL = "gemini-3.5-flash-lite";
export const ADVANCED_MODEL = "gemini-3.8-flash";
export const modelNames: Record<Model, string> = {
  [STANDARD_MODEL]: "Gemini 3.5 Flash-Lite",
  [ADVANCED_MODEL]: "Gemini 3.8 Flash",
};

export function normalizeModel(value: unknown): Model {
  return value === ADVANCED_MODEL || value === "gemini-2.5-pro" ? ADVANCED_MODEL : STANDARD_MODEL;
}

export function normalizeThinking(value: unknown): ThinkingLevel {
  return value === "high" || value === "medium" ? value : "low";
}
