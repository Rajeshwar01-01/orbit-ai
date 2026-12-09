import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSSE, runAssistant } from "./assistant";
import { defaultState } from "./storage";
import type { Message, Settings } from "../types";
import { requestedMode, textOf } from "./files";

afterEach(() => vi.unstubAllGlobals());
const message: Message = {
  id: "q",
  role: "user",
  content: "Help me research Ada Lovelace",
  timestamp: Date.now(),
};
const settings = (): Settings => ({
  ...defaultState().settings,
  apiKey: "fake-key-used-only-in-tests",
  demo: false,
});
function stream(parts: unknown[], tail = true) {
  const data = parts.map((p) => `data: ${JSON.stringify(p)}\n\n`).join("");
  // Use byte chunks that split JSON tokens, SSE delimiters, and UTF-8 characters.
  const bytes = new TextEncoder().encode(tail ? data.trimEnd() : data);
  return new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 13)
          c.enqueue(bytes.slice(i, i + 13));
        c.close();
      },
    }),
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
const chunk = (parts: unknown[]) => ({
  candidates: [{ content: { role: "model", parts } }],
});

describe("Gemini streaming and tools", () => {
  it("uses the image model for image requests and returns its actual output bytes", async () => {
    const image = { type: "image", mime_type: "image/png", data: "iVBORw0KGgo=" };
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ steps: [{ type: "model_output", content: [image] }] })));
    vi.stubGlobal("fetch", fetcher);
    const prompt = "Can you create an image of a river?";
    const result = await runAssistant({ messages: [{ ...message, content: prompt }], settings: settings(), mode: requestedMode(prompt), signal: new AbortController().signal, onText: vi.fn(), onStatus: vi.fn() });
    expect(fetcher.mock.calls[0][0]).toContain("/v1beta/interactions");
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({ model: "gemini-3.1-flash-image", store: false, response_format: { type: "image" } });
    expect(result.generated).toEqual({ name: "orbit-image.png", mime: image.mime_type, data: image.data });
  });

  it("sends attached file content as context and packages a generated document for download", async () => {
    const fetcher = vi.fn().mockResolvedValue(stream([chunk([{ text: "```csv\nTopic,Value\nOrbit,42\n```" }])]));
    vi.stubGlobal("fetch", fetcher);
    const prompt = "Create a CSV from these notes";
    const result = await runAssistant({ messages: [{ ...message, content: prompt }], settings: settings(), mode: requestedMode(prompt), files: [{ name: "notes.txt", mime: "text/plain", data: btoa("Orbit has value 42.") }], signal: new AbortController().signal, onText: vi.fn(), onStatus: vi.fn() });
    const request = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(request.contents[0].parts[1].text).toContain("Orbit has value 42.");
    expect(request.systemInstruction.parts[0].text).toContain("Return only its contents");
    expect(result.generated?.name).toBe("orbit-document.csv");
    expect(textOf(result.generated!)).toBe("Topic,Value\nOrbit,42\n");
    expect(requestedMode("Explain how to generate an image")).toBe("chat");
  });
  it("retains an incomplete SSE event for the next chunk", () => {
    const parsed = parseSSE('data: {"candidates":[]}\r\n\r\ndata: {"ca');
    expect(parsed.events).toHaveLength(1);
    expect(parsed.rest).toBe('data: {"ca');
  });
  it("streams multi-byte text and consumes a final event without a trailing separator", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          stream([chunk([{ text: "Hello " }]), chunk([{ text: "世界 ✨" }])]),
        ),
    );
    const onText = vi.fn();
    const result = await runAssistant({
      messages: [message],
      settings: { ...settings(), grounding: false },
      signal: new AbortController().signal,
      onText,
      onStatus: vi.fn(),
    });
    expect(result.text).toBe("Hello 世界 ✨");
    expect(onText).toHaveBeenLastCalledWith(result.text);
    expect(result.debug.mode).toBe("live");
  });
  it("executes Wikipedia function calling and returns tool results with signatures intact", async () => {
    const modelCall = {
      functionCall: {
        id: "tool-call-1",
        name: "search_wikipedia",
        args: { topic: "Ada Lovelace" },
      },
      thoughtSignature: "preserve-this",
    };
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(stream([chunk([modelCall])]))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: "Ada Lovelace",
            extract: "English mathematician.",
            content_urls: {
              desktop: { page: "https://en.wikipedia.org/wiki/Ada_Lovelace" },
            },
          }),
        ),
      )
      .mockResolvedValueOnce(
        stream([chunk([{ text: "Ada was an English mathematician." }])]),
      );
    vi.stubGlobal("fetch", fetcher);
    const s = settings();
    const result = await runAssistant({
      messages: [message],
      settings: s,
      signal: new AbortController().signal,
      onText: vi.fn(),
      onStatus: vi.fn(),
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.sources).toHaveLength(1);
    expect(result.debug.wikipedia).toBe(true);
    const firstRequest = fetcher.mock.calls[0];
    expect(firstRequest[0]).toContain(
      "gemini-3.5-flash-lite:streamGenerateContent?alt=sse",
    );
    expect(firstRequest[1].headers["x-goog-api-key"]).toBe(s.apiKey);
    expect(firstRequest[0]).not.toContain(s.apiKey);
    const generation = JSON.parse(firstRequest[1].body).generationConfig;
    expect(generation.thinkingConfig.thinkingLevel).toBe("LOW");
    expect(generation).not.toHaveProperty("temperature");
    const continuation = JSON.parse(fetcher.mock.calls[2][1].body);
    expect(continuation.contents[1].parts[0].thoughtSignature).toBe(
      "preserve-this",
    );
    expect(
      continuation.contents[2].parts[0].functionResponse.response.title,
    ).toBe("Ada Lovelace");
    expect(continuation.contents[2].parts[0].functionResponse.id).toBe("tool-call-1");
  });
  it("does not fetch Wikipedia or expose tools when grounding is off", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(stream([chunk([{ text: "A helpful answer." }])]));
    vi.stubGlobal("fetch", fetcher);
    await runAssistant({
      messages: [{ ...message, content: "What is quantum computing?" }],
      settings: { ...settings(), grounding: false },
      signal: new AbortController().signal,
      onText: vi.fn(),
      onStatus: vi.fn(),
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).tools).toBeUndefined();
  });
  it("reports provider quota errors clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { message: "Quota exceeded" } }),
            { status: 429 },
          ),
        ),
    );
    await expect(
      runAssistant({
        messages: [message],
        settings: settings(),
        signal: new AbortController().signal,
        onText: vi.fn(),
        onStatus: vi.fn(),
      }),
    ).rejects.toThrow("Gemini API quota");
  });
  it("does not convert safety refusals to empty success responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          stream([{ promptFeedback: { blockReason: "SAFETY" } }]),
        ),
    );
    await expect(
      runAssistant({
        messages: [message],
        settings: settings(),
        signal: new AbortController().signal,
        onText: vi.fn(),
        onStatus: vi.fn(),
      }),
    ).rejects.toThrow("SAFETY");
  });
  it("supports aborting the simulated stream", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      runAssistant({
        messages: [message],
        settings: { ...settings(), demo: true, grounding: false },
        signal: controller.signal,
        onText: vi.fn(),
        onStatus: vi.fn(),
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
