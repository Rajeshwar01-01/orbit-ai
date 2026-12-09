import type { AssetData, AssetRef } from "../types";
import { api } from "./account";
import { encodeBytes, fileMime, isText, maxFileBytes, maxTextBytes, safeName } from "./files";

type LocalAsset = AssetRef & { blob: Blob };
let db: Promise<IDBDatabase> | undefined;
function database() {
  db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("orbit-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("assets", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { db = undefined; reject(new Error("Orbit could not open browser file storage.")); };
  });
  return db;
}

export async function readDeviceFile(file: File): Promise<AssetData> {
  const name = safeName(file.name);
  const mime = fileMime(name);
  if (!mime) throw new Error(`${name} is unsupported. Choose PDF, PNG, JPG, WebP, TXT, Markdown, CSV, JSON, or WAV.`);
  const limit = isText(mime) ? maxTextBytes : maxFileBytes;
  if (!file.size || file.size > limit) throw new Error(`${name} must be between 1 byte and ${isText(mime) ? "96 KB" : "5 MB"}.`);
  return { name, mime, data: encodeBytes(new Uint8Array(await file.arrayBuffer())) };
}

export async function saveFile(file: AssetData, cloud: boolean, signal?: AbortSignal): Promise<AssetRef> {
  if (cloud) return api<AssetRef>("/assets", "POST", file, signal);
  const blob = new Blob([Uint8Array.from(atob(file.data), char => char.charCodeAt(0))], { type: file.mime });
  const ref: AssetRef = { id: crypto.randomUUID(), name: file.name, mime: file.mime, size: blob.size, location: "browser" };
  const transaction = (await database()).transaction("assets", "readwrite");
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(new Error("Browser file storage is full or unavailable."));
    transaction.objectStore("assets").put({ ...ref, blob } satisfies LocalAsset);
  });
  return ref;
}

export async function loadFile(file: AssetRef): Promise<Blob> {
  if (file.location === "cloud") {
    const response = await fetch(`/api/assets/${file.id}`, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error(`Orbit could not load ${file.name}. Sign in to the account that saved it.`);
    return response.blob();
  }
  const transaction = (await database()).transaction("assets", "readonly");
  return new Promise((resolve, reject) => {
    const request = transaction.objectStore("assets").get(file.id);
    request.onsuccess = () => request.result?.blob ? resolve((request.result as LocalAsset).blob) : reject(new Error(`${file.name} is unavailable in this browser.`));
    request.onerror = () => reject(new Error(`Could not load ${file.name}.`));
  });
}

export async function listBrowserFiles(): Promise<AssetRef[]> {
  const transaction = (await database()).transaction("assets", "readonly");
  return new Promise((resolve, reject) => {
    const request = transaction.objectStore("assets").getAll();
    request.onsuccess = () => resolve((request.result as LocalAsset[]).map(({ id, name, mime, size, location }) => ({ id, name, mime, size, location })));
    request.onerror = () => reject(new Error("Orbit could not list the files saved in this browser."));
  });
}

export async function deleteBrowserFile(id: string) {
  const transaction = (await database()).transaction("assets", "readwrite");
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(new Error("Orbit could not delete this file from the browser."));
    transaction.objectStore("assets").delete(id);
  });
}

export async function attachmentData(ref: AssetRef): Promise<AssetData> {
  const blob = await loadFile(ref);
  return { name: ref.name, mime: ref.mime, data: encodeBytes(new Uint8Array(await blob.arrayBuffer())) };
}

export async function downloadFile(file: AssetRef) {
  const url = URL.createObjectURL(await loadFile(file));
  const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareFile(file: AssetRef) {
  if (file.location === "cloud") {
    const { url } = await api<{ url: string }>(`/assets/${file.id}/share`, "POST");
    return url;
  }
  const shareable = new File([await loadFile(file)], file.name, { type: file.mime });
  if (!navigator.canShare?.({ files: [shareable] })) throw new Error("File sharing is unavailable in this browser. Download the file to share it.");
  await navigator.share({ files: [shareable], title: file.name });
  return null;
}
