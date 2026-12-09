import { decodeBytes, fileMime, isAudio, isText, maxFileBytes, maxTextBytes, safeName } from "../src/lib/files";
import { RequestError } from "./errors";

export function decodeAsset(input: { name?: unknown; mime?: unknown; data?: unknown }) {
  const name = typeof input.name === "string" ? safeName(input.name) : "";
  const mime = fileMime(name);
  const data = input.data;
  if (!mime || mime !== input.mime || typeof data !== "string" || !data.length || /[^A-Za-z0-9+/=]/.test(data)) throw new RequestError(400, "Orbit could not read this file type.");
  let bytes: Uint8Array<ArrayBuffer>;
  try { bytes = decodeBytes(data); } catch { throw new RequestError(400, "The file encoding is invalid."); }
  if (!bytes.length || bytes.byteLength > (isText(mime) ? maxTextBytes : maxFileBytes)) throw new RequestError(413, "This file exceeds its upload limit.");
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const matches = mime === "image/png" ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)
    : mime === "image/jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : mime === "image/webp" ? text(0, 4) === "RIFF" && text(8, 12) === "WEBP"
    : isAudio(mime) ? bytes.length > 44 && text(0, 4) === "RIFF" && text(8, 12) === "WAVE"
    : mime === "application/pdf" ? text(0, 1024).includes("%PDF-") : !bytes.includes(0);
  if (!matches) throw new RequestError(400, "The file contents do not match its extension.");
  return { name, mime, bytes };
}
