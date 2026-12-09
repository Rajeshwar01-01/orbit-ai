import { useRef, useState } from "react";
import type { AssetRef } from "../types";
import { readDeviceFile, saveFile } from "../lib/browserFiles";
import { maxContextBytes, maxFiles } from "../lib/files";

export function useAttachments(scope: string, cloud: boolean, notice: (text: string) => void) {
  const [draft, setDraft] = useState<{ scope: string; files: AssetRef[] }>({ scope, files: [] });
  const [uploadingScope, setUploadingScope] = useState("");
  const latestScope = useRef(scope);
  latestScope.current = scope;
  const upload = useRef(false);
  const files = draft.scope === scope ? draft.files : [];
  const saveDraft = (files: AssetRef[]) => setDraft({ scope, files });
  const total = (items: { size: number }[]) => items.reduce((sum, file) => sum + file.size, 0);

  function attachExisting(file: AssetRef) {
    if (upload.current || files.some(other => other.id === file.id)) return false;
    if (files.length >= maxFiles || total([...files, file]) > maxContextBytes) {
      notice("Attach up to four files and 12 MB per message.");
      return false;
    }
    saveDraft([...files, file]);
    return true;
  }

  async function attachUploads(uploads: File[]) {
    if (!uploads.length || upload.current) return;
    if (uploads.length + files.length > maxFiles || total([...files, ...uploads]) > maxContextBytes) {
      notice("Attach up to four files and 12 MB per message.");
      return;
    }
    upload.current = true;
    setUploadingScope(scope);
    const attached = [...files];
    try {
      for (const file of uploads) {
        if (latestScope.current !== scope) break;
        try { attached.push(await saveFile(await readDeviceFile(file), cloud)); }
        catch (error) { notice(error instanceof Error ? error.message : "Orbit could not attach a file."); }
      }
      if (latestScope.current === scope) saveDraft(attached);
    } finally {
      upload.current = false;
      setUploadingScope("");
    }
  }
  return { files, uploading: uploadingScope === scope, attachUploads, attachExisting,
    remove: (id: string) => { if (!upload.current) saveDraft(files.filter(file => file.id !== id)); },
    clear: () => saveDraft([]),
  };
}
