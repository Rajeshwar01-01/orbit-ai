import type { AssetData, AssetRef, Workspace } from "../src/types";
import { encodeBytes, maxContextBytes, maxFiles } from "../src/lib/files";
import { RequestError } from "../server/errors";
import { decodeAsset } from "../server/files";

interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
interface Bucket {
  put(key: string, bytes: Uint8Array): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}
export interface SiteEnv { DB: { prepare(query: string): Statement }; BUCKET: Bucket; ORBIT_GEMINI_API_KEY?: string }
type StoredAsset = Omit<AssetRef, "location">;
const fields = "id, name, mime, size";
const fileRef = (file: StoredAsset): AssetRef => ({ ...file, location: "cloud" });
const hex = (bytes: Uint8Array) => [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
const hash = async (value: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));

export function cloudWorkspace(env: SiteEnv, owner: string) {
  const { DB, BUCKET } = env;
  const ownedAsset = (id: string) => DB.prepare(`SELECT ${fields} FROM orbit_assets WHERE owner = ? AND id = ?`).bind(owner, id).first<StoredAsset>();
  async function download(file: StoredAsset | null) {
    if (!file) throw new RequestError(404, "File unavailable or download link expired.");
    const object = await BUCKET.get(file.id);
    if (!object) throw new RequestError(404, "File unavailable.");
    const name = encodeURIComponent(file.name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16)}`);
    return new Response(object.body, { headers: {
      "Content-Type": file.mime, "Content-Length": String(file.size), "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Referrer-Policy": "no-referrer",
    } });
  }
  return {
    async load() {
      const row = await DB.prepare("SELECT revision, workspace FROM orbit_workspaces WHERE owner = ?").bind(owner).first<{ revision: number; workspace: string }>();
      return { revision: row?.revision ?? 0, workspace: row ? JSON.parse(row.workspace) as Workspace : null };
    },
    async save(revision: number, workspace: Workspace) {
      const operation = revision === 0
        ? DB.prepare("INSERT OR IGNORE INTO orbit_workspaces (owner, revision, workspace) VALUES (?, 1, ?)").bind(owner, JSON.stringify(workspace))
        : DB.prepare("UPDATE orbit_workspaces SET revision = revision + 1, workspace = ? WHERE owner = ? AND revision = ?").bind(JSON.stringify(workspace), owner, revision);
      if (!(await operation.run()).meta.changes) throw new RequestError(409, "This workspace changed in another tab. Export your changes or reload before saving again.");
      return revision + 1;
    },
    async list() {
      const { results } = await DB.prepare(`SELECT ${fields} FROM orbit_assets WHERE owner = ? ORDER BY created DESC`).bind(owner).all<StoredAsset>();
      return results.map(fileRef);
    },
    async upload(input: { name?: unknown; mime?: unknown; data?: unknown }) {
      const { name, mime, bytes } = decodeAsset(input);
      const id = crypto.randomUUID();
      const size = bytes.length;
      await BUCKET.put(id, bytes);
      try {
        const result = await DB.prepare(`INSERT INTO orbit_assets (id, owner, name, mime, size, created)
          SELECT ?, ?, ?, ?, ?, ? FROM (
            SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS used FROM orbit_assets WHERE owner = ?
          ) WHERE count < 250 AND used + ? <= 104857600`).bind(id, owner, name, mime, size, Date.now(), owner, size).run();
        if (!result.meta.changes) throw new RequestError(413, "Your cloud storage is full. Remove a file and try again.");
      } catch (error) {
        await BUCKET.delete(id).catch(() => {});
        throw error;
      }
      return fileRef({ id, name, mime, size });
    },
    async remove(id: string) {
      if (!(await DB.prepare("DELETE FROM orbit_assets WHERE owner = ? AND id = ?").bind(owner, id).run()).meta.changes) throw new RequestError(404, "File unavailable.");
      await BUCKET.delete(id);
    },
    async share(id: string) {
      const token = hex(crypto.getRandomValues(new Uint8Array(32)));
      const result = await DB.prepare("UPDATE orbit_assets SET share_hash = ?, share_until = ? WHERE owner = ? AND id = ?").bind(await hash(token), Date.now() + 7 * 86400000, owner, id).run();
      if (!result.meta.changes) throw new RequestError(404, "File unavailable.");
      return token;
    },
    async download(id: string) { return download(await ownedAsset(id)); },
    async downloadPublic(token: string) {
      return download(await DB.prepare(`SELECT ${fields} FROM orbit_assets WHERE share_hash = ? AND share_until > ?`).bind(await hash(token), Date.now()).first<StoredAsset>());
    },
    async inputs(ids: string[]) {
      const references = await Promise.all([...new Set(ids)].slice(0, maxFiles).map(ownedAsset));
      if (references.some(file => !file)) throw new RequestError(404, "An attachment is unavailable in your account.");
      const files = references.filter(file => file !== null);
      if (files.reduce((sum, file) => sum + file.size, 0) > maxContextBytes) throw new RequestError(413, "Attach up to 12 MB per request.");
      const loaded: AssetData[] = [];
      for (const file of files) {
        const object = await BUCKET.get(file.id);
        if (!object) throw new RequestError(404, "An attachment is unavailable in your account.");
        loaded.push({ name: file.name, mime: file.mime, data: encodeBytes(new Uint8Array(await object.arrayBuffer())) });
      }
      return loaded;
    },
  };
}
