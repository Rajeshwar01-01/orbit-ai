import assets from "orbit:assets";
import type { AccountView, Provider, Workspace } from "../src/types";
import { isImage, knownId, maxAssetRequest, maxFiles } from "../src/lib/files";
import { RequestError } from "../server/errors";
import { checkProvider, decodeChatInput, respondWithProvider } from "../server/providers";
import { cleanWorkspace } from "../server/workspace";
import { cloudWorkspace, type SiteEnv } from "./cloud";

const apiHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: apiHeaders });
const validProvider = (value: unknown): value is Provider => value === "gemini" || value === "openai";
const validKey = (value: unknown): value is string => typeof value === "string" && /^\S{15,512}$/.test(value);
const balance = () => ({ credits: { date: new Date().toISOString().slice(0, 10), daily: 0, extra: 0, pro: false }, ledger: [] });

async function readJSON(request: Request, limit = 16384): Promise<Record<string, unknown>> {
  if (!request.body || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") throw new RequestError(415, "Send a JSON request.");
  if (Number(request.headers.get("Content-Length")) > limit) throw new RequestError(413, "This request is too large.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); throw new RequestError(413, "This request is too large."); }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
  } finally { reader.releaseLock(); }
  try {
    const data = JSON.parse(chunks.join(""));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch { throw new RequestError(400, "Invalid JSON request."); }
}

async function reply(request: Request, cloud: ReturnType<typeof cloudWorkspace>, env: SiteEnv) {
  const data = await readJSON(request, 768 * 1024);
  const selected = data.provider === "demo" ? null : data.provider;
  if (selected !== null && !validProvider(selected)) throw new RequestError(400, "Choose an AI provider.");
  const provider: Provider | null = selected;
  const mode = data.mode === "image" || data.mode === "document" ? data.mode : "chat";
  const ids = data.assetIds ?? [];
  if (!Array.isArray(ids) || ids.length > maxFiles || ids.some(id => !knownId(id))) throw new RequestError(400, "Invalid attachments.");
  if (!provider && (mode !== "chat" || ids.length)) throw new RequestError(409, "Connect an AI provider to analyze or generate files.");
  let input: ReturnType<typeof decodeChatInput>;
  try { input = decodeChatInput(data); }
  catch { throw new RequestError(400, "Enter a message before requesting a reply."); }
  const personalKey = request.headers.get("X-Orbit-Provider-Key");
  if (personalKey && !validKey(personalKey)) throw new RequestError(400, "Enter a complete provider key.");
  const hostedKey = !personalKey && provider === "gemini" ? env.ORBIT_GEMINI_API_KEY : undefined;
  if (provider && !personalKey && !hostedKey) throw new RequestError(409, "Reconnect your provider in Developer options.");
  const files = await cloud.inputs(ids);
  if (mode === "image" && files.some(file => !isImage(file.mime))) throw new RequestError(400, "Only image references are supported for image generation.");

  const writer = new TransformStream<Uint8Array>();
  const output = writer.writable.getWriter();
  const encoder = new TextEncoder();
  let write = Promise.resolve();
  const emit = (event: object) => {
    write = write.then(() => output.write(encoder.encode(JSON.stringify(event) + "\n")));
    void write.catch(() => {});
  };
  const stop = new AbortController();
  void output.closed.catch(() => stop.abort());
  const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(mode === "image" ? 125000 : 85000)]);
  let emitted = "";
  async function stream() {
    try {
      const { generated, ...result } = await respondWithProvider({ ...input, mode, files, signal,
        onStatus: value => emit({ type: "status", value }),
        onText(value) {
          const replace = !value.startsWith(emitted);
          emit({ type: "text", value: replace ? value : value.slice(emitted.length), replace });
          emitted = value;
        },
      }, provider, personalKey || hostedKey || "");
      signal.throwIfAborted();
      if (generated) result.assets = [await cloud.upload(generated)];
      emit({ type: "done", result, ...balance() });
    } catch (error) {
      emit({ type: "error", message: signal.aborted ? "The request stopped or timed out." : error instanceof Error ? error.message : "Orbit could not finish the reply." });
    } finally {
      await write.then(() => output.close()).catch(() => {});
    }
  }
  void stream();
  return new Response(writer.readable, { headers: { ...apiHeaders, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

export default {
  async fetch(request: Request, env: SiteEnv) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;
    if (!pathname.startsWith("/api/")) {
      const asset = assets[pathname === "/" ? "/index.html" : pathname];
      if (!asset || (method !== "GET" && method !== "HEAD")) return new Response("Page unavailable", { status: 404 });
      return new Response(method === "HEAD" ? null : asset.body, { headers: {
        "Content-Type": asset.contentType, "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
      } });
    }
    try {
      if (method !== "GET" && request.headers.get("Origin") !== url.origin) throw new RequestError(403, "This request must come from the Orbit website.");
      const owner = request.headers.get("oai-authenticated-user-id");
      const email = request.headers.get("oai-authenticated-user-email");
      const route = `${method} ${pathname}`;
      const cloud = cloudWorkspace(env, owner ?? "");
      if (route === "GET /api/config") return json({ emailEnabled: false, authMode: "chatgpt" });
      const token = /^\/api\/share\/([a-f\d]{64})$/.exec(pathname)?.[1];
      if (method === "GET" && token) return await cloud.downloadPublic(token);
      if (route === "GET /api/account") {
        const account: AccountView | null = owner && email ? { email, authMode: "chatgpt", verified: true, admin: false, providers: [], hostedGemini: !!env.ORBIT_GEMINI_API_KEY, ...balance(), ...await cloud.load() } : null;
        return json({ account });
      }
      if (!owner || !email) throw new RequestError(401, "Sign in to your Orbit account to continue.");
      if (route === "PUT /api/workspace") {
        const { revision, workspace } = await readJSON(request, 1024 * 1024);
        if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) throw new RequestError(400, "Invalid workspace revision.");
        return json({ revision: await cloud.save(revision, cleanWorkspace(workspace as Workspace)) });
      }
      if (route === "GET /api/assets") return json({ files: await cloud.list() });
      if (route === "POST /api/assets") return json(await cloud.upload(await readJSON(request, maxAssetRequest)), 201);
      if (route === "POST /api/provider") {
        const { provider, key } = await readJSON(request);
        if (!validProvider(provider) || !validKey(key)) throw new RequestError(400, "Choose a provider and enter a complete key.");
        try { await checkProvider(provider, key); }
        catch { throw new RequestError(400, "The provider could not verify this key or model access."); }
        return json({ providers: [provider] });
      }
      if (route === "POST /api/respond") return await reply(request, cloud, env);
      const fileMatch = /^\/api\/assets\/([^/]+)(\/share)?$/.exec(pathname);
      if (fileMatch && knownId(fileMatch[1])) {
        const id = fileMatch[1];
        if (!fileMatch[2] && method === "GET") return await cloud.download(id);
        if (!fileMatch[2] && method === "DELETE") { await cloud.remove(id); return json({ deleted: true }); }
        if (fileMatch[2] && method === "POST") return json({ url: `${url.origin}/api/share/${await cloud.share(id)}` });
      }
      throw new RequestError(404, "This Orbit route is unavailable.");
    } catch (error) {
      return error instanceof RequestError ? json({ error: error.message }, error.status) : json({ error: "Orbit could not complete this request." }, 500);
    }
  },
};
