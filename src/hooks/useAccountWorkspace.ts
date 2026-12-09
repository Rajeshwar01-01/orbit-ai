import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { AccountView, AppState, Provider } from "../types";
import { AccountError, accountState, api, workspaceFrom, type Balance } from "../lib/account";
import { loadState } from "../lib/storage";

type Sync = { revision: number; last: string; running?: Promise<void>; blocked?: boolean };

export function useAccountWorkspace({ state, setState, busy, notice, enabled }: {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  busy: boolean;
  notice: (text: string) => void;
  enabled: boolean;
}) {
  const [account, setAccount] = useState<AccountView | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(enabled);
  const [providerSelection, selectProvider] = useState<Provider | "demo">("demo");
  const [providerKeys, setProviderKeys] = useState<Partial<Record<Provider, string>>>({});
  const provider: Provider | "demo" = providerSelection !== "demo" && (account?.providers.includes(providerSelection) || (providerSelection === "gemini" && account?.hostedGemini)) ? providerSelection : "demo";
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const sync = useRef<Sync | null>(null);
  const signedIn = useCallback(() => !!sync.current, []);
  const latest = useRef(state);
  latest.current = state;

  const enterAccount = useCallback((view: AccountView) => {
    const next = accountState(view);
    sync.current = { revision: view.revision, last: JSON.stringify(workspaceFrom(next)) };
    latest.current = next;
    setAccount(view);
    setProviderKeys({});
    setSyncError("");
    selectProvider(view.providers[0] ?? (view.hostedGemini ? "gemini" : "demo"));
    setState(next);
  }, [setState]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api<{ account: AccountView | null }>("/account", "GET", undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]))
      .then(response => { if (!controller.signal.aborted && response.account) enterAccount(response.account); })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoadingAccount(false); });
    return () => controller.abort();
  }, [enabled, enterAccount]);

  const flush = useCallback(async () => {
    const tracking = sync.current;
    if (!tracking) return;
    while (tracking.running) await tracking.running;
    if (sync.current !== tracking || tracking.blocked) return;
    const workspace = workspaceFrom(latest.current);
    const serialized = JSON.stringify(workspace);
    if (serialized === tracking.last) return;
    const save = async () => {
      setSyncing(true);
      try {
        const result = await api<{ revision: number }>("/workspace", "PUT", { workspace, revision: tracking.revision });
        tracking.revision = result.revision;
        tracking.last = serialized;
        if (sync.current === tracking) setSyncError("");
      } catch (error) {
        if (sync.current === tracking) {
          tracking.blocked = error instanceof AccountError && [401, 409].includes(error.status);
          setSyncError(error instanceof Error ? error.message : "Workspace sync failed. Your changes are still open in this tab.");
        }
        throw error;
      } finally { if (sync.current === tracking) setSyncing(false); }
    };
    tracking.running = save();
    try { await tracking.running; }
    finally { tracking.running = undefined; }
  }, []);

  useEffect(() => {
    if (!account || busy) return;
    const save = () => void flush().catch(() => {});
    const timer = window.setTimeout(save, 350);
    window.addEventListener("online", save);
    return () => { clearTimeout(timer); window.removeEventListener("online", save); };
  }, [account, state, busy, flush]);

  // Warn when closing a tab with unfinished account changes, without putting private history in localStorage.
  useEffect(() => {
    if (!account) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (busy || (sync.current && sync.current.last !== JSON.stringify(workspaceFrom(latest.current)))) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [account, busy]);

  const updateBalance = useCallback(({ credits, ledger }: Balance) => {
    setAccount(current => current && { ...current, credits, ledger });
    setState(current => ({ ...current, credits }));
  }, [setState]);

  const signOut = async () => {
    if (busy) throw new Error("Stop or finish the current reply before signing out.");
    // A changed workspace in another tab can be exported locally even if its revision can no longer be saved.
    try { await flush(); }
    catch { throw new Error("Your latest changes could not sync. Download the Excel workbook before signing out, or try signing out again after reconnecting."); }
    if (account?.authMode === "chatgpt") {
      window.location.assign("/signout-with-chatgpt?return_to=%2F");
      return;
    }
    try { await api("/auth/logout", "POST"); }
    catch (error) { if (!(error instanceof AccountError && error.status === 401)) throw error; }
    sync.current = null;
    setAccount(null);
    setSyncError("");
    selectProvider("demo");
    setProviderKeys({});
    setState(loadState());
    notice("Signed out of Orbit.");
  };

  return { account, loadingAccount, provider, selectProvider, enterAccount, signOut, updateBalance, syncing, syncError,
    signedIn,
    providerKey: provider === "demo" ? undefined : providerKeys[provider],
    setProviderKey: (provider: Provider, key?: string) => setProviderKeys(current => ({ ...current, [provider]: key })),
    setProviders: (providers: Provider[]) => setAccount(current => current && { ...current, providers }),
  };
}
