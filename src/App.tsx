import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  Menu,
  ChevronDown,
  Code2,
  Sparkles,
  Zap,
  Check,
  X,
  MessageSquare,
  PanelRightClose,
  Globe2,
  FlaskConical,
} from "lucide-react";
import type {
  AppState,
  Conversation,
  CreditAction,
  Message,
  Panel,
  Settings,
  Theme,
} from "./types";
import {
  charge,
  dayKey,
  freshConversation,
  loadState,
  rollover,
  STORAGE_KEY,
} from "./lib/storage";
import { builtInThemes, themeVariables } from "./lib/themes";
import { runAssistant, type AssistantRequest } from "./lib/assistant";
import { AccountError, api, providerName, runAccountChat, type Balance } from "./lib/account";
import { downloadWorkbook, orbitWorkbook } from "./lib/workbook";
import { ADVANCED_MODEL } from "./lib/models";
import { useAccountWorkspace } from "./hooks/useAccountWorkspace";
import { Sidebar } from "./components/Sidebar";
import { Welcome } from "./components/Welcome";
import { Composer } from "./components/Composer";
import { MessageCard } from "./components/MessageCard";
import { Dialog } from "./components/Dialog";
import { ThemeStudio } from "./components/ThemeStudio";
import { DeveloperPanel, Toggle } from "./components/DeveloperPanel";
import { Pricing } from "./components/Pricing";
import { AccountPanel, PlansPanel, ProviderControls } from "./components/AccountPanels";

const utcDay = () => new Date().toISOString().slice(0, 10);

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [input, setInput] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [preview, setPreview] = useState<Theme | null>(null);
  const [pricing, setPricing] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [status, setStatus] = useState("Orbit is thinking…");
  const [toast, setToast] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const saveFailed = useRef(false);
  const active =
    state.conversations.find((c) => c.id === state.activeId) ??
    state.conversations[0];
  const activeTheme =
    [...builtInThemes, ...state.customThemes].find(
      (t) => t.id === state.themeId,
    ) ?? builtInThemes[0];
  const theme = panel === "themes" && preview ? preview : activeTheme;
  const notice = useCallback((text: string) => setToast(text), []);
  const { account, provider, loadingAccount, selectProvider, enterAccount, setProviders, signOut, signedIn, syncing, syncError, updateBalance } = useAccountWorkspace({ state, setState, busy: !!busyId, notice });
  const credits = rollover(state.credits, account ? utcDay() : dayKey());
  const isLive = account ? provider !== "demo" : !!state.settings.apiKey && !state.settings.demo;
  const connectedName = provider === "demo" ? "Gemini" : providerName[provider];
  const byok = account ? provider !== "demo" : !!state.settings.apiKey;

  useEffect(() => {
    if (account || loadingAccount) return;
    const save = () => {
      if (signedIn()) return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
        saveFailed.current = false;
      } catch {
        if (!saveFailed.current) {
          setToast(
            "Could not save in this browser. Export your conversations to keep a copy.",
          );
          saveFailed.current = true;
        }
      }
    };
    const timer = setTimeout(save, 250);
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [state, account, loadingAccount, signedIn]);
  useEffect(() => {
    const refresh = () => {
      const date = account ? utcDay() : dayKey();
      setState((s) =>
        s.credits.date === date
          ? s
          : { ...s, credits: rollover(s.credits, date) },
      );
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [account?.email]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (stickRef.current)
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: busyId ? "instant" : "smooth",
      });
  }, [active.messages, busyId]);
  useEffect(() => {
    stickRef.current = true;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    setInput("");
  }, [state.activeId]);
  useEffect(
    () => () => {
      abortRef.current?.abort();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    },
    [],
  );
  useEffect(() => {
    const style = themeVariables(theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme.background);
    document.documentElement.style.colorScheme = style.colorScheme;
  }, [theme]);

  const closePanel = () => {
    setPanel(null);
    setPreview(null);
  };
  const openPanel = (p: Panel) => {
    setPreview(null);
    setPanel(p);
    if (p === "developer")
      setState((s) => ({ ...s, settings: { ...s.settings, developer: true } }));
  };
  const updateSettings = (patch: Partial<Settings>) =>
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  const updateConversation = (
    id: string,
    fn: (c: Conversation) => Conversation,
  ) =>
    setState((s) => ({
      ...s,
      conversations: s.conversations.map((c) => (c.id === id ? fn(c) : c)),
    }));
  const newChat = useCallback(() => {
    setInput("");
    setState((s) => {
      const empty = s.conversations.find((c) => !c.messages.length);
      if (empty) return { ...s, activeId: empty.id };
      const c = freshConversation();
      return { ...s, conversations: [c, ...s.conversations], activeId: c.id };
    });
    closePanel();
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        newChat();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [newChat]);

  async function send(text: string, retry = false) {
    const prompt = text.trim();
    if (!prompt || abortRef.current) return;
    if (loadingAccount) { notice("Orbit is checking your session. Try sending again in a moment."); return; }
    if (prompt.length > 12000) {
      notice("Please keep each message under 12,000 characters.");
      return;
    }
    const s = stateRef.current;
    const conversation = s.conversations.find((c) => c.id === s.activeId)!;
    const cost = s.settings.model === ADVANCED_MODEL ? 3 : 1;
    const before = rollover(s.credits, account ? utcDay() : dayKey());
    const nextCredits = account ? before : charge(before, cost, !!s.settings.apiKey.trim());
    if (!nextCredits) {
      setPricing(true);
      notice(
        "You’ve used today’s credits. Add a pack, try Pro, or connect your own key.",
      );
      return;
    }
    const reserved = {
      daily: before.daily - nextCredits.daily,
      extra: before.extra - nextCredits.extra,
      date: before.date,
    };
    const controller = new AbortController();
    abortRef.current = controller;
    const id = crypto.randomUUID(),
      convId = conversation.id;
    const user: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
      timestamp: Date.now(),
    };
    const bot: Message = {
      id,
      role: "assistant",
      content: "",
      timestamp: Date.now(),
    };
    let history = conversation.messages;
    if (retry) {
      const lastUser = history.findLastIndex((m) => m.role === "user");
      history = lastUser < 0 ? [] : history.slice(0, lastUser);
    }
    history = [...history, user];
    setInput("");
    setBusyId(id);
    setStatus("Orbit is thinking…");
    stickRef.current = true;
    setState((current) => ({
      ...current,
      credits: nextCredits,
      conversations: current.conversations.map((c) =>
        c.id === convId
          ? {
              ...c,
              title: c.messages.length ? c.title : prompt.slice(0, 48),
              messages: [...history, bot],
              updatedAt: Date.now(),
            }
          : c,
      ),
    }));
    let partial = "";
    const patchBot = (patch: Partial<Message>) =>
      updateConversation(convId, (c) => ({
        ...c,
        messages: c.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));
    const refund = () =>
      setState((current) => {
        const c = rollover(current.credits);
        if (signedIn()) return current;
        return {
          ...current,
          credits: {
            ...c,
            daily:
              reserved.date === c.date
                ? Math.min(10, c.daily + reserved.daily)
                : c.daily,
            extra: c.extra + reserved.extra,
          },
        };
      });
    try {
      const request: AssistantRequest = {
        messages: history,
        settings: { ...s.settings },
        signal: controller.signal,
        onText: (content) => {
          partial = content;
          patchBot({ content });
        },
        onStatus: setStatus,
      };
      const result = account ? await runAccountChat(request, provider).then(({ result, ...balance }) => { updateBalance(balance); return result; }) : await runAssistant(request);
      patchBot({
        content: result.text,
        sources: result.sources,
        debug: result.debug,
        note: result.note,
      });
    } catch (e) {
      if (!account) refund();
      if (account && e instanceof AccountError && e.status === 402) setPricing(true);
      if (controller.signal.aborted)
        patchBot({
          content:
            partial ||
            "Response stopped. Send a message whenever you’re ready.",
          note: account ? "Response stopped" : "Stopped · credits refunded",
        });
      else
        patchBot({
          content:
            e instanceof Error
              ? e.message
              : "Something went wrong. Please try again.",
          error: true,
          note: "No credits charged for this response.",
        });
    } finally {
      abortRef.current = null;
      setBusyId("");
    }
  }
  const exportChats = () => {
    downloadWorkbook(orbitWorkbook(state.conversations, credits, account));
    notice("Excel workbook downloaded.");
  };
  const changePlan = async (action: CreditAction) => {
    try {
      if (account) updateBalance(await api<Balance>("/plan", "POST", { action }));
      else setState(s => ({ ...s, credits: action === "topup" ? { ...s.credits, extra: s.credits.extra + 100 } : { ...s.credits, pro: action === "pro" } }));
      if (action === "free") setState(s => ["emerald", "cyber"].includes(s.themeId) ? { ...s, themeId: "midnight" } : s);
      setPricing(false);
      notice(action === "pro" ? "Test Pro activated. No payment was collected." : action === "topup" ? "100 test credits added." : "Switched to Free.");
    } catch (error) { notice(error instanceof Error ? error.message : "The plan could not be updated."); }
  };
  const deleteConversation = () => {
    if (!deleteId) return;
    if (busyId) abortRef.current?.abort();
    setState((s) => {
      const conversations = s.conversations.filter((c) => c.id !== deleteId);
      if (!conversations.length) conversations.push(freshConversation());
      return {
        ...s,
        conversations,
        activeId: s.activeId === deleteId ? conversations[0].id : s.activeId,
      };
    });
    setDeleteId("");
  };
  const saveTheme = (t: Theme) => {
    setState((s) => ({
      ...s,
      customThemes: [...s.customThemes.filter((x) => x.id !== t.id), t],
      themeId: t.id,
    }));
    setPreview(null);
  };
  const toggleDeveloper = () => {
    const enabled = !state.settings.developer;
    updateSettings({ developer: enabled });
    if (enabled) openPanel("developer");
    else if (panel === "developer") closePanel();
  };
  return (
    <div className="app-shell" style={themeVariables(theme) as CSSProperties}>
      <Sidebar
        conversations={state.conversations}
        activeId={state.activeId}
        onSelect={(id) => setState((s) => ({ ...s, activeId: id }))}
        onNew={newChat}
        onDelete={setDeleteId}
        onRename={(id, title) =>
          updateConversation(id, (c) => ({ ...c, title }))
        }
        onPanel={openPanel}
        onUpgrade={() => openPanel("plans")}
        pro={credits.pro}
        open={mobileNav}
        onClose={() => setMobileNav(false)}
        onExport={exportChats}
        accountEmail={account?.email}
      />
      <main className="main-workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileNav(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            <div className="workspace-breadcrumb">
              <span>Workspace</span>
              <span>/</span>
              <strong>AI assistant</strong>
              <ChevronDown size={13} />
            </div>
            <button
              className={`connection-badge ${isLive ? "live" : ""}`}
              onClick={() => openPanel("developer")}
            >
              {isLive ? (
                <span className="availability-dot" />
              ) : (
                <FlaskConical size={12} />
              )}
              {isLive ? `${connectedName} connected` : "Demo mode"}
            </button>
          </div>
          <div className="topbar-right">
            <div className="developer-toggle">
              <Code2 size={16} />
              <span>Developer mode</span>
              <Toggle
                checked={state.settings.developer}
                label="Developer mode"
                onChange={toggleDeveloper}
              />
            </div>
            <div className="header-separator" />
            <button className="credits-button" onClick={() => openPanel("plans")}>
              <Zap size={15} />
              <span>
                {credits.pro
                  ? "Pro Plan · Unlimited"
                  : byok
                    ? "BYOK · No limits"
                    : `Free Plan: ${credits.daily}/10 Credits`}
              </span>
              {!credits.pro && credits.extra > 0 && <b>+{credits.extra}</b>}
            </button>
            <button className="upgrade-button" onClick={() => setPricing(true)}>
              <Sparkles size={14} />
              <span>{credits.pro ? "Pro active" : "Upgrade"}</span>
            </button>
          </div>
        </header>
        <div className="workspace-content">
          <div className="conversation-heading">
            <div>
              <span className="workspace-label">
                <MessageSquare size={14} /> YOUR THINKING SPACE
              </span>
              <span className="conversation-title">
                {active.messages.length
                  ? active.title
                  : "Good things start with a question."}
              </span>
            </div>
            <button
              className="icon-button"
              aria-label="Open theme studio"
              title="Personalize your space"
              onClick={() => openPanel("themes")}
            >
              <span className="theme-dots">
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>
          <div
            className={`chat-scroll ${!active.messages.length ? "welcome-scroll" : ""}`}
            ref={scrollRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stickRef.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 120;
            }}
          >
            {!active.messages.length ? (
              <Welcome onPrompt={(text) => void send(text)} demo={!isLive} />
            ) : (
              <div
                className="message-list"
                role="log"
                aria-label="Conversation"
              >
                {active.messages.map((m, i) => (
                  <MessageCard
                    key={m.id}
                    message={m}
                    streaming={busyId === m.id}
                    status={status}
                    developer={state.settings.developer}
                    canVoice={credits.pro || byok}
                    onUpgrade={() => setPricing(true)}
                    onError={notice}
                    onRetry={
                      m.role === "assistant" &&
                      i === active.messages.length - 1 &&
                      !busyId
                        ? () => {
                            const last = active.messages.findLast(
                              (x) => x.role === "user",
                            );
                            if (last) void send(last.content, true);
                          }
                        : undefined
                    }
                  />
                ))}
                <div className="conversation-end">
                  <Globe2 size={12} />
                  <span>{account ? "Saved to your private Orbit account." : "Your conversations stay in this browser."}</span>
                </div>
              </div>
            )}
          </div>
          <div className="sr-only" role="status" aria-live="polite">
            {busyId ? status : "Ready for your next message."}
          </div>
          {account && (syncError || syncing) && <p className={`sync-status ${syncError ? "sync-error" : ""}`} role={syncError ? "alert" : "status"}>{syncError || "Saving to your account…"}{syncError && <button className="text-link" onClick={exportChats}>Export to Excel</button>}</p>}
          <Composer
            value={input}
            onChange={setInput}
            onSend={(text) => void send(text)}
            onStop={() => abortRef.current?.abort()}
            busy={!!busyId}
            settings={account ? { ...state.settings, demo: provider === "demo" } : state.settings}
            openAI={provider === "openai"}
            onModel={(model) => updateSettings({ model })}
            onGrounding={() =>
              updateSettings({ grounding: !state.settings.grounding })
            }
            onDeveloper={() => openPanel("developer")}
            onError={notice}
            canVoice={credits.pro || byok}
            onUpgrade={() => setPricing(true)}
            empty={!active.messages.length}
          />
        </div>
        {!credits.pro && (
          <div className="ad-banner">
            <span className="ad-label">SPONSOR SPACE</span>
            <span>A small space for great discoveries.</span>
            <span className="ad-placeholder">Ad placeholder</span>
            <button onClick={() => setPricing(true)}>
              Go ad-free with Pro
            </button>
          </div>
        )}
      </main>
      {panel && (
        <Dialog
          title={{ themes: "Theme studio", developer: "Developer options", account: "Orbit account", plans: "Plans and credits" }[panel]}
          subtitle={
            panel === "themes" ? "Personalize your workspace." : panel === "developer" ? "Set up providers and tune their responses." : panel === "account" ? "Keep your workspace across devices." : "Manage your balance and credit activity."
          }
          onClose={closePanel}
          drawer
        >
          {panel === "themes" ? (
            <ThemeStudio
              active={activeTheme}
              custom={state.customThemes}
              pro={credits.pro}
              onSelect={(t) => {
                setState((s) => ({ ...s, themeId: t.id }));
                setPreview(null);
              }}
              onPreview={setPreview}
              onSave={saveTheme}
              onDelete={(id) => {
                setState((s) => ({
                  ...s,
                  customThemes: s.customThemes.filter((t) => t.id !== id),
                  themeId: s.themeId === id ? "midnight" : s.themeId,
                }));
                setPreview(null);
              }}
              onError={notice}
              onUpgrade={() => {
                closePanel();
                setPricing(true);
              }}
            />
          ) : panel === "account" ? (
            <AccountPanel account={account} replying={!!busyId} onSignIn={view => {
              if (abortRef.current) abortRef.current.abort();
              enterAccount(view);
              notice("Your Orbit email is verified.");
            }} onSignOut={signOut} />
          ) : panel === "plans" ? (
            <PlansPanel account={account} credits={credits} onBalance={updateBalance} onExport={exportChats} onPricing={() => { closePanel(); setPricing(true); }} />
          ) : (
            <DeveloperPanel
              settings={state.settings}
              onChange={updateSettings}
              onNotice={notice}
              openAI={provider === "openai"}
              onAccount={() => openPanel("account")}
              accountControls={account ? <ProviderControls account={account} active={provider} onActive={selectProvider} onProviders={setProviders} /> : undefined}
            />
          )}
        </Dialog>
      )}
      {pricing && (
        <Pricing
          pro={credits.pro}
          onClose={() => setPricing(false)}
          onPro={() => changePlan("pro")}
          onFree={() => changePlan("free")}
          onTopUp={() => changePlan("topup")}
          onBYOK={() => {
            setPricing(false);
            openPanel("developer");
          }}
        />
      )}
      {deleteId && (
        <Dialog
          title="Delete this conversation?"
          subtitle={account ? "Permanently remove this conversation from your Orbit account." : "Permanently remove this conversation from this browser."}
          onClose={() => setDeleteId("")}
        >
          <div className="confirmation-actions">
            <button
              className="secondary-button"
              onClick={() => setDeleteId("")}
            >
              Keep conversation
            </button>
            <button className="danger-button" onClick={deleteConversation}>
              Delete conversation
            </button>
          </div>
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          <span>{toast}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {panel && (
        <button className="sr-only" onClick={closePanel}>
          <PanelRightClose />
          Close panel
        </button>
      )}
    </div>
  );
}
