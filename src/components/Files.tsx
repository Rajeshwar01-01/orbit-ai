import { useEffect, useState } from "react";
import { Download, FileText, Link2, Plus, Trash2 } from "lucide-react";
import type { AssetRef } from "../types";
import { api } from "../lib/account";
import { deleteBrowserFile, downloadFile, listBrowserFiles, loadFile, shareFile } from "../lib/browserFiles";
import { isAudio, isImage } from "../lib/files";

const errorText = (error: unknown) => error instanceof Error ? error.message : "Orbit could not complete the file action.";
export function MessageAsset({ file, onError }: { file: AssetRef; onError: (text: string) => void }) {
  const [preview, setPreview] = useState("");
  const [shareLink, setShareLink] = useState("");
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    if (!isImage(file.mime) && !isAudio(file.mime)) return;
    let url = "", canceled = false;
    loadFile(file).then(blob => {
      if (!canceled) { url = URL.createObjectURL(blob); setPreview(url); }
    }).catch(() => {});
    return () => { canceled = true; if (url) URL.revokeObjectURL(url); };
  }, [file]);
  async function share() {
    if (file.location === "cloud" && !window.confirm(`Create a seven-day download link for ${file.name}? Anyone with the link can download this file. A new link replaces the prior link.`)) return;
    setSharing(true);
    try {
      const link = await shareFile(file);
      if (link) setShareLink(link);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) onError(errorText(error));
    } finally { setSharing(false); }
  }
  return <div className="orbit-asset">
    {preview && (isAudio(file.mime)
      ? <audio controls src={preview} aria-label={`Play ${file.name}`} preload="none" />
      : <img src={preview} alt={file.name} loading="lazy" />)}
    <div className="orbit-asset-actions">
      <FileText size={15} aria-hidden="true" /> <span title={file.name}>{file.name}</span>
      <button type="button" className="icon-button" aria-label={`Download ${file.name}`} onClick={() => void downloadFile(file).catch(error => onError(errorText(error)))} title="Download file"><Download size={15} /></button>
      <button type="button" className="icon-button" disabled={sharing} aria-label={`Share ${file.name}`} onClick={() => void share()} title="Share file"><Link2 size={15} /></button>
    </div>
    {shareLink && <div className="orbit-share-link"><span>Download link for anyone with the URL</span><input aria-label="Public download link" className="field" readOnly value={shareLink} onFocus={event => event.target.select()} /><button className="secondary-button" type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(shareLink); onError("Share link copied."); }
      catch { onError("Select the link and copy it."); }
    }}>Copy link</button></div>}
  </div>;
}

export function FileLibrary({ signedIn, onAttach, onDelete, disabled }: { signedIn: boolean; onAttach: (file: AssetRef) => void; onDelete: (id: string) => void; disabled: boolean }) {
  const [files, setFiles] = useState<AssetRef[]>([]);
  const [status, setStatus] = useState("Loading saved files…");
  useEffect(() => {
    const abort = new AbortController();
    const list = signedIn ? api<{ files: AssetRef[] }>("/assets", "GET", undefined, abort.signal).then(result => result.files) : listBrowserFiles();
    list.then(files => { if (!abort.signal.aborted) { setFiles(files); setStatus(""); } }).catch(error => {
      if (!abort.signal.aborted) setStatus(errorText(error));
    });
    return () => abort.abort();
  }, [signedIn]);
  const remove = async (file: AssetRef) => {
    if (!window.confirm(signedIn ? `Permanently delete ${file.name} and disable its download link?` : `Permanently delete ${file.name} from this browser?`)) return;
    try {
      if (signedIn) await api(`/assets/${file.id}`, "DELETE");
      else await deleteBrowserFile(file.id);
      setFiles(items => items.filter(item => item.id !== file.id));
      onDelete(file.id);
    } catch (error) { setStatus(errorText(error)); }
  };
  return <div className="drawer-content orbit-file-library">
    <p>{signedIn ? "Reuse the files saved in your account." : "Uploads, recordings, and generated files are saved in this browser."}</p>
    {status && <p role="status">{status}</p>}
    {!status && !files.length && <p>No saved files yet. Attach a file from your device to get started.</p>}
    {files.map(file => <div className="orbit-asset-actions" key={file.id}>
      <FileText size={16} aria-hidden="true" /><span title={file.name}>{file.name}</span>
      <button className="icon-button" disabled={disabled} aria-label={`Attach ${file.name}`} title="Attach to this conversation" onClick={() => onAttach(file)}><Plus size={17} /></button>
      <button className="icon-button" aria-label={`Download ${file.name}`} title="Download file" onClick={() => void downloadFile(file).catch(error => setStatus(errorText(error)))}><Download size={16} /></button>
      <button className="icon-button" aria-label={`Delete ${file.name}`} title="Delete file" disabled={disabled} onClick={() => void remove(file)}><Trash2 size={16} /></button>
    </div>)}
  </div>;
}
