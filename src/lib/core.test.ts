import { afterEach, describe, expect, it, vi } from "vitest";
import {
  charge,
  dayKey,
  defaultState,
  loadState,
  rollover,
  STORAGE_KEY,
} from "./storage";
import { foreground, validateTheme } from "./themes";
import { extractTopic, fetchWikipedia } from "./wikipedia";
import { encodeVoiceWav } from "./voiceAudio";
import { browserTranslationLanguages, localTranslationLanguages, speechLanguages, translationLanguages } from "./languages";
import { translateText } from "./languageModels";

afterEach(() => vi.unstubAllGlobals());

it("lists every supported translation language and all multilingual speech tokens", () => {
  expect(speechLanguages).toHaveLength(99);
  expect(localTranslationLanguages).toHaveLength(100);
  expect(translationLanguages).toHaveLength(new Set([...browserTranslationLanguages, ...localTranslationLanguages]).size);
  expect(translationLanguages).toEqual(expect.arrayContaining(["hi", "mr", "bn", "ta", "te", "ur", "zh-Hant"]));
});

it("uses the selected language pair and releases the browser translator", async () => {
  const signal = new AbortController().signal;
  const translate = vi.fn().mockResolvedValue("नमस्ते");
  const destroy = vi.fn();
  const create = vi.fn().mockResolvedValue({ translate, destroy });
  vi.stubGlobal("window", { Translator: { availability: vi.fn().mockResolvedValue("available"), create } });
  await expect(translateText("Hello", "en", "hi", "browser", "", signal, vi.fn())).resolves.toBe("नमस्ते");
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: "en", targetLanguage: "hi", signal }));
  expect(translate).toHaveBeenCalledWith("Hello", { signal });
  expect(destroy).toHaveBeenCalledOnce();
});

it("encodes microphone samples as a playable mono 16-bit PCM WAV", () => {
  const buffer = encodeVoiceWav(Float32Array.of(-1.5, 0, 1.5), 16000);
  const header = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("RIFF");
  expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe("WAVE");
  expect(header.getUint32(4, true)).toBe(42);
  expect(header.getUint32(24, true)).toBe(16000);
  expect(header.getUint16(22, true)).toBe(1);
  expect(header.getUint16(34, true)).toBe(16);
  expect(header.getUint32(40, true)).toBe(6);
  expect([44, 46, 48].map(offset => header.getInt16(offset, true))).toEqual([-32768, 0, 32767]);
});

describe("daily credits and top-ups", () => {
  const balance = { date: dayKey(), daily: 2, extra: 100, pro: false };
  it("charges Flash from the daily allowance", () =>
    expect(charge(balance, 1, false)).toEqual({ ...balance, daily: 1 }));
  it("splits a Pro-model charge between daily and purchased credits", () =>
    expect(charge(balance, 3, false)).toEqual({
      ...balance,
      daily: 0,
      extra: 99,
    }));
  it("rejects a charge when there are insufficient credits", () =>
    expect(charge({ ...balance, daily: 0, extra: 2 }, 3, false)).toBeNull());
  it("bypasses credits for Pro and BYOK", () => {
    expect(charge({ ...balance, pro: true }, 3, false)?.daily).toBe(2);
    expect(charge(balance, 3, true)).toEqual(balance);
  });
  it("resets only daily credits and preserves purchased credits on a new day", () =>
    expect(rollover(balance, "2099-01-02")).toEqual({
      ...balance,
      daily: 10,
      date: "2099-01-02",
    }));
});

describe("theme import and contrast", () => {
  const theme = {
    name: "Ocean",
    background: "#112233",
    surface: "#223344",
    accent: "#88aaff",
    userBubble: "#334455",
    botBubble: "#223344",
    radius: "pill",
  };
  it("accepts a portable theme and assigns a fresh safe id", () =>
    expect(validateTheme({ ...theme, id: "midnight" })).toMatchObject({
      ...theme,
      id: expect.stringMatching(/^custom-/),
    }));
  it("rejects CSS or script injection in a color", () =>
    expect(() =>
      validateTheme({ ...theme, accent: "url(https://example.com)" }),
    ).toThrow("hex"));
  it("rejects missing names and invalid bubble shapes", () => {
    expect(() => validateTheme({ ...theme, name: "" })).toThrow();
    expect(() => validateTheme({ ...theme, radius: "anything" })).toThrow();
  });
  it("selects dark text for mid-gray and light text for dark surfaces", () => {
    expect(foreground("#888888")).toBe("#18191e");
    expect(foreground("#101114")).toBe("#f2f2f6");
  });
});

describe("storage recovery", () => {
  it("recovers from invalid saved JSON", () => {
    vi.stubGlobal("localStorage", { getItem: () => "{broken" });
    expect(loadState().credits.daily).toBe(10);
  });
  it("preserves valid settings and history and clamps invalid controls", () => {
    const saved = defaultState();
    const prior = { ...saved.settings, model: "gemini-2.5-pro", thinking: "invalid", maxTokens: -4 };
    saved.credits.extra = -2;
    vi.stubGlobal("localStorage", {
      getItem: (key: string) =>
        key === STORAGE_KEY ? JSON.stringify({ ...saved, settings: prior }) : null,
    });
    const loaded = loadState();
    expect(loaded.settings.thinking).toBe("low");
    expect(loaded.settings.model).toBe("gemini-3.8-flash");
    expect(loaded.settings.maxTokens).toBe(256);
    expect(loaded.credits.extra).toBe(0);
    expect(loaded.activeId).toBe(saved.activeId);
  });
});

describe("Wikipedia grounding", () => {
  it("extracts a concise factual topic", () => {
    expect(extractTopic("What is quantum computing in simple terms?")).toBe(
      "Quantum computing",
    );
    expect(extractTopic("Search Wikipedia for Ada Lovelace")).toBe(
      "Ada Lovelace",
    );
    expect(extractTopic("How does photosynthesis work?")).toBe(
      "Photosynthesis",
    );
    expect(extractTopic("Explain a concept")).toBeNull();
    expect(extractTopic("Write a poem")).toBeNull();
  });
  it("calls the specified live summary endpoint and attaches the article source", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            title: "Ada Lovelace",
            extract: "A mathematician.",
            content_urls: {
              desktop: { page: "https://en.wikipedia.org/wiki/Ada_Lovelace" },
            },
          }),
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    expect(await fetchWikipedia("Ada Lovelace")).toMatchObject({
      title: "Ada Lovelace",
      extract: "A mathematician.",
    });
    expect(fetcher.mock.calls[0][0]).toBe(
      "https://en.wikipedia.org/api/rest_v1/page/summary/Ada_Lovelace",
    );
  });
  it("handles a missing page and ambiguous topics gracefully", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 404 }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ type: "disambiguation" })),
        ),
    );
    await expect(fetchWikipedia("Missing")).rejects.toThrow(
      "No Wikipedia article",
    );
    await expect(fetchWikipedia("Mercury")).rejects.toThrow("several meanings");
  });
});
