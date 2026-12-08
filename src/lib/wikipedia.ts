import type { WikiSource } from "../types";

export function extractTopic(prompt: string): string | null {
  const p = prompt.trim().replace(/[?.!]+$/, "");
  const match = p.match(
    /^(?:search\s+(?:on\s+)?wikipedia\s*(?:for|about|:)?\s*|(?:what|who)\s+(?:is|are|was|were)\s+|tell\s+me\s+about\s+|explain\s+(?:(?:the\s+)?(?:concept|idea)\s+of\s+)?|define\s+|how\s+does\s+)(.+)/i,
  );
  if (!match) return null;
  let topic = match[1]
    .replace(/\s+(?:work|works)$/i, "")
    .replace(
      /\s+(?:in simple terms|simply|like i(?:'m| am) \d+|for beginners|in detail|briefly|step by step)$/i,
      "",
    )
    .replace(/^the\s+/i, "")
    .trim();
  if (
    /^(?:a |an )?concept$|^(?:a |an )?idea$|^how to\b|^me\b/i.test(topic) ||
    topic.length < 2 ||
    topic.length > 100
  )
    return null;
  topic = topic[0].toUpperCase() + topic.slice(1);
  return topic;
}

export async function fetchWikipedia(
  topic: string,
  signal?: AbortSignal,
): Promise<WikiSource> {
  const timeout = AbortSignal.timeout(10000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const clean = topic.trim().replace(/\s+/g, "_");
  const response = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean)}`,
    { signal: combined, headers: { Accept: "application/json" } },
  );
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? `No Wikipedia article found for “${topic}”.`
        : `Wikipedia is unavailable (${response.status}).`,
    );
  const data = await response.json();
  if (data.type === "disambiguation")
    throw new Error(
      `“${topic}” has several meanings. Try a more specific topic.`,
    );
  if (!data.extract) throw new Error(`No summary is available for “${topic}”.`);
  const url =
    data.content_urls?.desktop?.page ??
    `https://en.wikipedia.org/wiki/${encodeURIComponent(clean)}`;
  if (!url.startsWith("https://en.wikipedia.org/"))
    throw new Error("The article source URL was invalid.");
  return {
    title: data.title ?? topic,
    extract: data.extract,
    url,
    description: data.description,
  };
}
