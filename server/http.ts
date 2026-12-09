import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { Provider, Workspace } from "../src/types";
import { checkProvider, decodeChatInput, respondWithProvider } from "./providers";
import { normalizeEmail, RequestError, SESSION_SECONDS, type openStore } from "./store";
import { cleanWorkspace } from "./workspace";
import { isImage, knownId, maxAssetRequest, maxContextBytes, maxFiles } from "../src/lib/files";
import { decodeAsset } from "./files";

type Options = {
  store: ReturnType<typeof openStore>;
  origin: string;
  staticDir?: string;
  sendCode?: (email: string, code: string) => Promise<void>;
  adminEmails?: string[];
  check?: typeof checkProvider;
  respond?: typeof respondWithProvider;
  hostedGemini?: { key: string };
};

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2",
};
const sessionName = "orbit_session";

function json(res: ServerResponse, payload: unknown, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function body(req: IncomingMessage, limit = 16384): Promise<Record<string, unknown>> {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json") throw new RequestError(415, "Send a JSON request.");
  if (Number(req.headers["content-length"]) > limit) throw new RequestError(413, "This request is too large. Export older conversations before continuing.");
  let bytes = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > limit) {
      req.resume();
      throw new RequestError(413, "This request is too large.");
    }
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch { throw new RequestError(400, "The JSON request is invalid."); }
}

function serveFile(res: ServerResponse, asset: { name: string; mime: string; bytes: Uint8Array } | undefined) {
  if (!asset) throw new RequestError(404, "This file is unavailable or its link expired.");
  const filename = encodeURIComponent(asset.name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16)}`);
  res.writeHead(200, {
    "Content-Type": asset.mime, "Content-Length": asset.bytes.byteLength,
    "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  res.end(asset.bytes);
}

export function createOrbitServer({ store, origin, staticDir, sendCode, adminEmails = [], check = checkProvider, respond = respondWithProvider, hostedGemini }: Options) {
  const allowedAdmins = new Set(adminEmails.map(normalizeEmail));
  const root = staticDir && resolve(staticDir);
  const secure = new URL(origin).protocol === "https:" ? "; Secure" : "";
  const credentials = new Map<string, { expires: number; keys: Map<Provider, string> }>();
  const inFlight = new Set<string>();
  const rate = new Map<string, { count: number; until: number }>();
  const cookie = (token: string, age: number) => `${sessionName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
  const tokenFrom = (req: IncomingMessage) => req.headers.cookie?.split(/;\s*/).find(v => v.startsWith(sessionName + "="))?.slice(sessionName.length + 1) ?? "";
  function throttle(id: string, max: number) {
    const now = Date.now();
    for (const [key, value] of rate) if (value.until <= now) rate.delete(key);
    const window = rate.get(id) ?? { count: 0, until: now + 600000 };
    if (++window.count > max) throw new RequestError(429, "Too many requests. Please try again in a few minutes.");
    rate.set(id, window);
  }
  function view(email: string, hash: string) {
    return { email, verified: true as const, admin: allowedAdmins.has(email), providers: [...(credentials.get(hash)?.keys.keys() ?? [])], hostedGemini: !!hostedGemini, ...store.account(email) };
  }
  function balance(email: string) {
    const { credits, ledger } = store.account(email);
    return { credits, ledger };
  }

  const server = createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "DENY");
    try {
      const path = new URL(req.url || "/", origin).pathname;
      const method = req.method || "GET";
      if (!path.startsWith("/api/")) {
        if (!root || !["GET", "HEAD"].includes(method)) throw new RequestError(404, "Page unavailable.");
        const file = resolve(root, "." + decodeURIComponent(path === "/" ? "/index.html" : path));
        if (!file.startsWith(root + sep)) throw new RequestError(404, "File unavailable.");
        const info = await stat(file).catch(() => undefined);
        if (!info?.isFile()) throw new RequestError(404, "File unavailable.");
        res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream", "Content-Length": info.size,
          "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
        if (method === "HEAD") res.end();
        else createReadStream(file).on("error", () => res.destroy()).pipe(res);
        return;
      }

      res.setHeader("Cache-Control", "no-store");
      if (method !== "GET" && req.headers.origin !== origin) throw new RequestError(403, "This request must come from the Orbit website.");
      const route = method + " " + path;
      const session = store.session(tokenFrom(req));
      const share = /^\/api\/share\/([\w-]{43})$/.exec(path);
      if (method === "GET" && share) {
        throttle("share:" + (req.socket.remoteAddress || "unknown"), 120);
        return serveFile(res, store.sharedAsset(share[1]));
      }
      if (route === "GET /api/config") return json(res, { emailEnabled: !!sendCode });
      if (route === "GET /api/account") return json(res, { account: session ? view(session.email, session.hash) : null });
      if (route === "POST /api/auth/request" || route === "POST /api/auth/verify") {
        if (!sendCode) throw new RequestError(503, "Email sign-in is unavailable on this host.");
        if (session) throw new RequestError(409, "Sign out before switching accounts.");
        const ip = req.socket.remoteAddress || "unknown";
        throttle(route + ip, route.endsWith("request") ? 15 : 60);
        const data = await body(req);
        const email = normalizeEmail(data.email);
        if (route.endsWith("request")) {
          const code = store.issueCode(email);
          try { await sendCode(email, code); }
          catch { store.revokeCode(email, code); throw new RequestError(502, "The email could not be sent. Try again shortly."); }
          return json(res, { sent: true });
        }
        const token = store.verifyCode(email, data.code);
        res.setHeader("Set-Cookie", cookie(token, SESSION_SECONDS));
        return json(res, { account: view(email, store.session(token)!.hash) });
      }
      if (!session) throw new RequestError(401, "Sign in with a verified Orbit account to continue.");
      const { email, hash, expires } = session;
      if (route === "GET /api/assets") return json(res, { files: store.listAssets(email) });
      if (route === "POST /api/assets") {
        throttle(`uploads:${email}`, 50);
        const { name, mime, bytes } = decodeAsset(await body(req, maxAssetRequest));
        return json(res, store.saveAsset(email, name, mime, bytes), 201);
      }
      const match = /^\/api\/assets\/([^/]+)(\/share)?$/.exec(path);
      if (match && knownId(match[1])) {
        const id = match[1];
        if (!match[2] && method === "GET") return serveFile(res, store.asset(email, id));
        if (!match[2] && method === "DELETE") {
          if (!store.deleteAsset(email, id)) throw new RequestError(404, "This file is unavailable.");
          return json(res, { deleted: true });
        }
        if (match[2] && method === "POST") {
          const token = store.shareAsset(email, id);
          return json(res, { url: `${origin}/api/share/${token}` });
        }
      }
      if (route === "POST /api/auth/logout") {
        if (inFlight.has(email)) throw new RequestError(409, "Wait for the current reply to stop before signing out.");
        credentials.delete(hash);
        store.logout(hash);
        res.setHeader("Set-Cookie", cookie("", 0));
        return json(res, { signedOut: true });
      }
      if (route === "POST /api/provider" || route === "DELETE /api/provider") {
        const { provider, key } = await body(req);
        if (provider !== "gemini" && provider !== "openai") throw new RequestError(400, "Choose an available provider.");
        if (method === "DELETE") credentials.get(hash)?.keys.delete(provider);
        else {
          throttle("provider:" + email, 20);
          if (typeof key !== "string" || !/^\S{15,512}$/.test(key)) throw new RequestError(400, "Enter a complete API key.");
          try { await check(provider, key); }
          catch { throw new RequestError(400, "The provider could not verify that key. Check its model permissions and try again."); }
          if (!store.session(tokenFrom(req))) throw new RequestError(401, "Sign in again to connect a provider.");
          for (const [id, entry] of credentials) if (entry.expires <= Date.now()) credentials.delete(id);
          const entry = credentials.get(hash) ?? { expires, keys: new Map<Provider, string>() };
          entry.keys.set(provider, key);
          credentials.set(hash, entry);
        }
        return json(res, { providers: [...(credentials.get(hash)?.keys.keys() ?? [])] });
      }
      if (route === "PUT /api/workspace") {
        const data = await body(req, 2 * 1024 * 1024);
        const revision = store.saveWorkspace(email, Number(data.revision), cleanWorkspace(data.workspace as Workspace));
        return json(res, { revision });
      }
      if (route === "POST /api/plan") {
        if (inFlight.has(email)) throw new RequestError(409, "Wait for the current reply before changing your plan.");
        const { action } = await body(req);
        if (action !== "free" && action !== "pro" && action !== "topup") throw new RequestError(400, "Choose a plan or credit pack.");
        store.plan(email, action);
        return json(res, balance(email));
      }
      if (route === "POST /api/admin/grant") {
        if (!allowedAdmins.has(email)) throw new RequestError(403, "Only Orbit administrators can grant credits.");
        const data = await body(req);
        const recipient = normalizeEmail(data.email);
        const credits = store.grant(recipient, Number(data.amount), email);
        return json(res, { email: recipient, extra: credits.extra, ...balance(email) });
      }
      if (route === "POST /api/respond") {
        const data = await body(req, 768 * 1024);
        if (inFlight.has(email)) throw new RequestError(409, "Wait for the current reply to finish.");
        if (data.provider !== "gemini" && data.provider !== "openai" && data.provider !== "demo") throw new RequestError(400, "Choose an available provider.");
        const provider = data.provider === "demo" ? null : data.provider;
        const personalKey = provider ? credentials.get(hash)?.keys.get(provider) : "";
        const hosted = !personalKey && provider === "gemini" ? hostedGemini : undefined;
        const key = personalKey || hosted?.key;
        if (provider && !key) throw new RequestError(409, "Reconnect this provider in Developer options, or switch to Demo.");
        let input: ReturnType<typeof decodeChatInput>;
        try { input = decodeChatInput(data); }
        catch { throw new RequestError(400, "Send a valid message before requesting a reply."); }
        const mode = data.mode === "image" || data.mode === "document" ? data.mode : "chat";
        const ids = data.assetIds ?? [];
        if (!Array.isArray(ids) || ids.length > maxFiles || ids.some(id => !knownId(id))) throw new RequestError(400, "Invalid attachment selection.");
        const assets = [...new Set<string>(ids)].map(id => store.asset(email, id));
        if (assets.some(asset => !asset)) throw new RequestError(404, "An attached file is unavailable in this account.");
        const attachments = assets.flatMap(asset => asset ? [asset] : []);
        if (attachments.reduce((total, asset) => total + asset.size, 0) > maxContextBytes) throw new RequestError(413, "Attach at most 12 MB per request.");
        if (mode === "image" && attachments.some(asset => !isImage(asset.mime))) throw new RequestError(400, "Attach an image as a reference when generating images.");
        if (!provider && (mode !== "chat" || attachments.length)) throw new RequestError(409, "Connect Gemini or OpenAI to analyze attachments or generate files.");
        const files = attachments.map(asset => ({ name: asset.name, mime: asset.mime, data: Buffer.from(asset.bytes).toString("base64") }));
        inFlight.add(email);
        const controller = new AbortController();
        res.once("close", () => { if (!res.writableEnded) controller.abort(); });
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(mode === "image" ? 125000 : 85000)]);
        res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no" });
        res.flushHeaders();
        const emit = (event: object) => { if (!res.destroyed) res.write(JSON.stringify(event) + "\n"); };
        let emitted = "";
        try {
          const result = await respond({ ...input, files, mode, signal, onStatus: value => emit({ type: "status", value }), onText: value => {
            emit({ type: "text", value: value.startsWith(emitted) ? value.slice(emitted.length) : value, replace: !value.startsWith(emitted) });
            emitted = value;
          } }, provider, key ?? "");
          signal.throwIfAborted();
          if (!result.text.trim()) throw new Error("The provider returned an empty reply.");
          const { generated, ...message } = result;
          if (generated) {
            const { name, mime, bytes } = decodeAsset(generated);
            message.assets = [store.saveAsset(email, name, mime, bytes)];
          }
          emit({ type: "done", result: message, ...balance(email) });
        } catch (error) {
          emit({ type: "error", message: signal.aborted ? "The provider request timed out." : error instanceof Error ? error.message : "The assistant could not finish this request." });
        } finally { inFlight.delete(email); res.end(); }
        return;
      }
      throw new RequestError(404, "This Orbit route is unavailable.");
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      if (error instanceof RequestError) json(res, { error: error.message }, error.status);
      else json(res, { error: "Orbit could not complete the request." }, 500);
    }
  });
  const cleanup = setInterval(() => {
    for (const [id, entry] of credentials) if (entry.expires <= Date.now()) credentials.delete(id);
  }, 60000);
  cleanup.unref();
  server.once("close", () => { clearInterval(cleanup); credentials.clear(); });
  return server;
}
