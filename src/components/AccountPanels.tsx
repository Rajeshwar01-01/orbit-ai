import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Download, KeyRound, Mail, Wallet } from "lucide-react";
import type { AccountView, Credits, Provider } from "../types";
import { api, providerName, type Balance } from "../lib/account";

const message = (error: unknown) => error instanceof Error ? error.message : "Try again in a moment.";

export function AccountPanel({ account, replying, onSignIn, onSignOut }: {
  account: AccountView | null;
  replying: boolean;
  onSignIn: (account: AccountView) => void;
  onSignOut: () => Promise<void>;
}) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<{ emailEnabled: boolean }>("/config", "GET", undefined, controller.signal).then(config => setEnabled(config.emailEnabled)).catch(() => {
      if (!controller.signal.aborted) setEnabled(false);
    });
    return () => controller.abort();
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  const requestCode = () => run(async () => { await api("/auth/request", "POST", { email }); setSent(true); });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!sent) return void requestCode();
    void run(async () => {
      const { account } = await api<{ account: AccountView }>("/auth/verify", "POST", { email, code });
      setSent(false);
      setCode("");
      onSignIn(account);
    });
  }
  return <div className="drawer-content account-tools">
    {account ? <>
      <div className="account-callout"><BadgeCheck size={21} /><div><strong>Email verified</strong><p>{account.email}</p></div></div>
      <p className="panel-description">Your conversations, theme choices, and plan are saved to this Orbit account.</p>
      <button className="secondary-button" disabled={busy} onClick={() => void run(onSignOut)}>{busy ? "Signing out…" : "Sign out"}</button>
    </> : <>
      <div className="account-callout"><Mail size={21} /><div><strong>Sign in with email</strong><p>Save chats, themes, and credits to your own account.</p></div></div>
      {enabled === null ? <p role="status">Checking sign-in availability…</p> : !enabled ? <p className="panel-description">Email sign-in is unavailable on this host. You can try the local demo and export your chats.</p> :
        <form className="account-form" onSubmit={submit}>
          <label className="field-label" htmlFor="orbit-email">Email address</label>
          <input id="orbit-email" autoComplete="email" className="field" type="email" value={email} onChange={e => setEmail(e.target.value)} readOnly={sent} required />
          {sent && <>
            <label className="field-label" htmlFor="orbit-code">Six-digit verification code</label>
            <input id="orbit-code" className="field" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} pattern="[0-9]{6}" required />
            <p className="field-help" role="status">Check your email. The code is valid for 10 minutes.</p>
          </>}
          <button className="primary-button" disabled={busy || replying}>{busy ? "Please wait…" : sent ? "Verify email" : "Email me a code"}</button>
          {replying && <p className="field-help">Finish the current reply before signing in.</p>}
          {sent && <div className="account-inline"><button type="button" className="text-link" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>Change email</button><button type="button" className="text-link" disabled={busy} onClick={() => void requestCode()}>Resend code</button></div>}
        </form>}
    </>}
    {error && <p role="alert" className="account-error">{error}</p>}
  </div>;
}

export function ProviderControls({ account, active, onActive, onProviders }: {
  account: AccountView;
  active: Provider | "demo";
  onActive: (active: Provider | "demo") => void;
  onProviders: (providers: Provider[]) => void;
}) {
  const [provider, setProvider] = useState<Provider>(active === "demo" ? "gemini" : active);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const connected = account.providers.includes(provider);
  async function change(connect: boolean) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ providers: Provider[] }>("/provider", connect ? "POST" : "DELETE", connect ? { provider, key: key.trim() } : { provider });
      onProviders(result.providers);
      if (connect) onActive(provider);
      else if (active === provider) onActive("demo");
      setKey("");
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  return <section className="account-tools provider-controls" aria-label="AI providers">
    <div className="byok-heading"><KeyRound size={17} /><h3>AI provider</h3></div>
    <label className="field-label" htmlFor="active-provider">Active provider</label>
    <select id="active-provider" className="field" value={active} onChange={e => onActive(e.target.value as Provider | "demo")}>
      <option value="demo">Orbit demo</option>
      {account.providers.map(id => <option key={id} value={id}>{providerName[id]}</option>)}
    </select>
    <p className="field-help">Bring your own key to use a provider’s API quota and skip Orbit credits. Keys are kept in server memory for this sign-in session.</p>
    <form className="account-form" onSubmit={e => { e.preventDefault(); void change(true); }}>
      <label className="field-label" htmlFor="connect-provider">Manage connection</label>
      <select id="connect-provider" className="field" value={provider} disabled={busy} onChange={e => { setProvider(e.target.value as Provider); setKey(""); setError(""); }}>
        <option value="gemini">Google Gemini</option><option value="openai">OpenAI (ChatGPT models)</option>
      </select>
      {connected ? <div className="account-inline"><span className="account-verified"><BadgeCheck size={15} /> API key verified</span><button type="button" className="secondary-button" disabled={busy} onClick={() => void change(false)}>Disconnect</button></div> : <>
        <label className="field-label" htmlFor="provider-key">{providerName[provider]} API key</label>
        <input id="provider-key" className="field" autoComplete="off" type="password" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} required />
        <button className="primary-button" disabled={busy || !key.trim()}>{busy ? "Verifying…" : `Connect ${providerName[provider]}`}</button>
        <a className="text-link" href={provider === "gemini" ? "https://aistudio.google.com/apikey" : "https://platform.openai.com/api-keys"} target="_blank" rel="noreferrer">Get an API key</a>
        {provider === "openai" && <p className="field-help">Use an OpenAI Platform API key. OpenAI API usage is billed separately from a ChatGPT subscription.</p>}
      </>}
    </form>
    {error && <p role="alert" className="account-error">{error}</p>}
  </section>;
}

export function PlansPanel({ credits, account, onPricing, onExport, onBalance }: {
  credits: Credits;
  account: AccountView | null;
  onPricing: () => void;
  onExport: () => void;
  onBalance: (updates: Balance) => void;
}) {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState(100);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function grant(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const result = await api<Balance & { email: string; extra: number }>("/admin/grant", "POST", { email, amount });
      onBalance(result);
      setNotice(`${result.email} now has ${result.extra} extra credits.`);
    } catch (error) { setNotice(message(error)); }
    finally { setBusy(false); }
  }
  return <div className="drawer-content account-tools">
    <div className="account-callout"><Wallet size={21} /><div><strong>{credits.pro ? "Test Pro plan" : "Free plan"}</strong><p>{credits.pro ? "Unlimited Orbit messages" : `${credits.daily}/10 daily credits`} · {credits.extra} extra credits</p></div></div>
    <button className="primary-button" onClick={onPricing}>Change plan or add credits</button>
    <p className="field-help">Upgrades and packs are simulated. {account ? "Daily credits reset at midnight UTC." : "Guest credits are stored in this browser."}</p>
    <button className="secondary-button" onClick={onExport}><Download size={16} /> Download Excel workbook</button>
    <div className="panel-divider" />
    <h3>Credit activity</h3>
    {account?.ledger.length ? <ol className="credit-activity">{account.ledger.map((entry, index) => <li key={`${entry.at}-${index}`}><div><strong>{entry.label}</strong><time dateTime={new Date(entry.at).toISOString()}>{new Date(entry.at).toLocaleString()}</time></div><span>{entry.amount > 0 ? `+${entry.amount}` : entry.amount < 0 ? entry.amount : "—"}</span></li>)}</ol> : <p className="panel-description">{account ? "Credit changes will appear here." : "Sign in to keep a credit activity record."}</p>}
    {account?.admin && <>
      <div className="panel-divider" />
      <h3>Grant credits</h3>
      <form className="account-form" onSubmit={grant}>
        <label className="field-label" htmlFor="grant-email">Verified account email</label><input id="grant-email" className="field" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <label className="field-label" htmlFor="grant-amount">Credits to add</label><input id="grant-amount" className="field" type="number" min="1" max="1000" value={amount} onChange={e => setAmount(Number(e.target.value))} required />
        <button className="primary-button" disabled={busy}>Grant credits</button>
      </form>
      {notice && <p role="status" className="field-help">{notice}</p>}
    </>}
  </div>;
}
