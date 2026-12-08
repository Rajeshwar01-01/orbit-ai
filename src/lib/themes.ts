import type { Theme } from "../types";

export const builtInThemes: Theme[] = [
  {
    id: "midnight",
    name: "Midnight Dark",
    background: "#101114",
    surface: "#191a1f",
    accent: "#b5a0f5",
    userBubble: "#30283f",
    botBubble: "#18191e",
    radius: "rounded",
  },
  {
    id: "light",
    name: "Clean Light",
    background: "#f6f7fb",
    surface: "#ffffff",
    accent: "#7154c5",
    userBubble: "#e7dffa",
    botBubble: "#ffffff",
    radius: "rounded",
  },
  {
    id: "emerald",
    name: "Emerald Pro",
    background: "#0c1614",
    surface: "#14231e",
    accent: "#75d5ac",
    userBubble: "#1e3e31",
    botBubble: "#14231e",
    radius: "rounded",
  },
  {
    id: "cyber",
    name: "Cyber Neon",
    background: "#10101c",
    surface: "#1b1830",
    accent: "#b4f060",
    userBubble: "#302347",
    botBubble: "#1b1830",
    radius: "rounded",
  },
];

export function luminance(hex: string) {
  const n = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((v) => {
      const c = parseInt(v, 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2];
}
export function foreground(hex: string) {
  return luminance(hex) > 0.19 ? "#18191e" : "#f2f2f6";
}
export function themeVariables(theme: Theme): Record<string, string> {
  const text = foreground(theme.background);
  return {
    "--bg": theme.background,
    "--surface": theme.surface,
    "--accent": theme.accent,
    "--user": theme.userBubble,
    "--bot": theme.botBubble,
    "--text": text,
    "--surface-text": foreground(theme.surface),
    "--accent-text": foreground(theme.accent),
    "--user-text": foreground(theme.userBubble),
    "--bot-text": foreground(theme.botBubble),
    "--muted": `color-mix(in srgb, ${text} 62%, ${theme.background})`,
    "--line": `color-mix(in srgb, ${text} 10%, transparent)`,
    "--radius":
      theme.radius === "sharp"
        ? "4px"
        : theme.radius === "pill"
          ? "30px"
          : "18px",
    colorScheme: luminance(theme.background) > 0.36 ? "light" : "dark",
  };
}
export function validateTheme(value: unknown): Theme {
  if (!value || typeof value !== "object")
    throw new Error("Paste a valid theme JSON object.");
  const t = value as Record<string, unknown>;
  if (typeof t.name !== "string" || !t.name.trim() || t.name.length > 40)
    throw new Error("Give your theme a name of 1–40 characters.");
  for (const key of [
    "background",
    "surface",
    "accent",
    "userBubble",
    "botBubble",
  ]) {
    if (typeof t[key] !== "string" || !/^#[0-9a-f]{6}$/i.test(t[key] as string))
      throw new Error(`The ${key} color must be a six-digit hex color.`);
  }
  if (!["sharp", "rounded", "pill"].includes(t.radius as string))
    throw new Error("Bubble shape must be sharp, rounded, or pill.");
  return {
    id: `custom-${crypto.randomUUID()}`,
    name: t.name.trim(),
    background: t.background as string,
    surface: t.surface as string,
    accent: t.accent as string,
    userBubble: t.userBubble as string,
    botBubble: t.botBubble as string,
    radius: t.radius as Theme["radius"],
  };
}
