import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  Menu,
  ChevronDown,
  Code2,
  Cloud,
  FolderOpen,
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
  Message,
  Panel,
  ReplyMode,
  Settings,
  Theme,
} from "./types";
import { freshConversation, loadState, STORAGE_KEY } from "./lib/storage";
import { builtInThemes, themeVariables } from "./lib/themes";
import { runAssistant, type AssistantRequest } from "./lib/assistant";
import { providerName, runAccountChat } from "./lib/account";
import { downloadWorkbook, orbitWorkbook } from "./lib/workbook";
import { useAccountWorkspace } from "./hooks/useAccountWorkspace";
import { useAttachments } from "./hooks/useAttachments";
import { contextAssets, isAudio, isImage, requestedMode } from "./lib/files";
import { attachmentData, saveFile } from "./lib/browserFiles";
import { Sidebar } from "./components/Sidebar";
import { Welcome } from "./components/Welcome";
import { Composer } from "./components/Composer";
import { MessageCard } from "./components/MessageCard";
import { Dialog } from "./components/Dialog";
import { ThemeStudio } from "./components/ThemeStudio";
import { DeveloperPanel, Toggle } from "./components/DeveloperPanel";
import { AccountPanel, ProviderControls } from "./components/AccountPanels";
import { FileLibrary } from "./components/Files";
import { TranslatorPanel } from "./components/TranslatorPanel";
import { loadLanguages, saveLanguages, type LanguagePreferences } from "./lib/languages";

const browserOnly = import.meta.env.MODE === "pages";

export default function App() {
  const [state, setState] = useState<AppState>(loadState);
  const [input, setInput] = useState("");
  const [languages, setLanguages] = useState(loadLanguages);
  const updateLanguages = (values: Partial<LanguagePreferences>) => setLanguages(current => ({ ...current, ...values }));
  const [replyMode, setReplyMode] = useState<ReplyMode>("chat");
  const [panel, setPanel] = useState<Panel>(null);
  const [preview, setPreview] = useState<Theme | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [status, setStatus] = useState("Orbit is thinking…");
  const [toast, setToast] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [projectDraft, setProjectDraft] = useState<{ chatId: string; name: string } | null>(null);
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
  const { account, provider, providerKey, setProviderKey, loadingAccount, selectProvider, enterAccount, setProviders, signOut, signedIn, syncing, syncError, updateBalance } = useAccountWorkspace({ state, setState, busy: !!busyId, notice, enabled: !browserOnly });
  const libraryName = account ? "Cloud files" : "Saved files";
  const isLive = account ? provider !== "demo" : !!state.settings.apiKey && !state.settings.demo;
  const connectedName = provider === "demo" ? "Gemini" : providerName[provider];
  const attachments = useAttachments(`${account?.email ?? "guest"}:${active.id}`, !!account, notice);

  useEffect(() => saveLanguages(languages), [languages]);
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
    setReplyMode("chat");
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
  const newChat = useCallback((project?: string) => {
    setInput("");
    setReplyMode("chat");
    setState((s) => {
      const empty = s.conversations.find((c) => !c.messages.length && c.project === project);
      if (empty) return { ...s, activeId: empty.id };
      const c = { ...freshConversation(), project };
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
    if (abortRef.current || attachments.uploading) return;
    if (loadingAccount) { notice("Orbit is checking your session. Try sending again in a moment."); return; }
    const s = stateRef.current;
    const conversation = s.conversations.find(c => c.id === s.activeId) ?? s.conversations[0];
    const previous = retry ? conversation.messages.findLast(message => message.role === "user") : undefined;
    const files = retry ? previous?.assets ?? [] : attachments.files;
    const mode = requestedMode(text, retry ? previous?.mode : replyMode);
    const attachmentPrompt = files.some(file => isAudio(file.mime))
      ? "Listen to my voice note and respond to the question or request I speak."
      : "Summarize the attached files and explain the important points.";
    const prompt = text.trim() || (files.length && mode === "chat" ? attachmentPrompt : "");
    if (!prompt) { if (files.length) notice("Describe what you want Orbit to create."); return; }
    if (prompt.length > 12000) {
      notice("Please keep each message under 12,000 characters.");
      return;
    }
    if (!isLive && (mode !== "chat" || files.length)) {
      notice("Connect a live AI model in Developer options to read a file or generate an image or document.");
      openPanel("developer");
      return;
    }
    if (mode === "image" && files.some(file => !isImage(file.mime))) {
      notice("For image generation, attach only image references. Switch off Generate image to analyze a PDF or text file.");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const id = crypto.randomUUID(),
      convId = conversation.id;
    const user: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
      timestamp: Date.now(),
      assets: files.length ? files : undefined,
      mode,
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
    if (!retry) { setInput(""); attachments.clear(); setReplyMode("chat"); }
    setBusyId(id);
    setStatus("Orbit is thinking…");
    stickRef.current = true;
    setState((current) => ({
      ...current,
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
    try {
      const fileContext = !isLive ? [] : mode === "image" ? files : contextAssets(history, account ? "cloud" : "browser");
      if (!account && fileContext.length) setStatus("Reading attachments…");
      const request: AssistantRequest = {
        messages: history,
        files: account ? undefined : await Promise.all(fileContext.map(attachmentData)),
        mode,
        settings: { ...s.settings },
        signal: controller.signal,
        onText: (content) => {
          partial = content;
          patchBot({ content });
        },
        onStatus: setStatus,
      };
      controller.signal.throwIfAborted();
      const result = account ? await runAccountChat(request, provider, fileContext.map(file => file.id), providerKey).then(({ result, ...balance }) => { updateBalance(balance); return result; }) : await runAssistant(request);
      controller.signal.throwIfAborted();
      const generated = result.generated ? [await saveFile(result.generated, false)] : result.assets;
      patchBot({
        content: result.text,
        sources: result.sources,
        debug: result.debug,
        note: result.note,
        assets: generated,
      });
    } catch (e) {
      if (controller.signal.aborted)
        patchBot({
          content:
            partial ||
            "Response stopped. Send a message whenever you’re ready.",
          note: "Response stopped",
        });
      else
        patchBot({
          content:
            e instanceof Error
              ? e.message
              : "Something went wrong. Please try again.",
          error: true,
        });
    } finally {
      abortRef.current = null;
      setBusyId("");
    }
  }
  const exportChats = () => {
    downloadWorkbook(orbitWorkbook(state.conversations, state.credits, account));
    notice("Excel workbook downloaded.");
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
        open={mobileNav}
        onClose={() => setMobileNav(false)}
        onExport={exportChats}
        accountEmail={account?.email}
        browserOnly={browserOnly}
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
            {!browserOnly && <button className="upgrade-button" aria-label={account ? "Open cloud files" : "Open Orbit account"} onClick={() => openPanel(account ? "files" : "account")}>
              <Cloud size={16} />
              <span>{account ? "Cloud files" : "Sign in"}</span>
            </button>}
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
            <button className="icon-button" aria-label="Move conversation to a project" title={active.project ? `Project: ${active.project}` : "Move to project"} onClick={() => setProjectDraft({ chatId: active.id, name: active.project ?? "" })}>
              <FolderOpen size={17} />
            </button>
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
            key={active.id}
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
            files={attachments.files}
            uploading={attachments.uploading}
            mode={replyMode}
            onMode={setReplyMode}
            onAttach={files => void attachments.attachUploads(files)}
            onRemove={attachments.remove}
            onLibrary={() => openPanel("files")}
            libraryName={libraryName}
            speechLanguage={languages.speech}
            onSpeechLanguage={speech => updateLanguages({ speech })}
            onTranslator={() => openPanel("translator")}
            empty={!active.messages.length}
          />
        </div>
      </main>
      {panel && (
        <Dialog
          title={{ themes: "Theme studio", developer: "Developer options", account: "Orbit account", files: libraryName, translator: "Translator" }[panel]}
          subtitle={
            panel === "themes" ? "Personalize your workspace." : panel === "developer" ? "Set up providers and tune their responses." : panel === "account" ? "Keep your free workspace across devices." : panel === "files" ? "Reuse files across saved conversations." : undefined
          }
          onClose={closePanel}
          drawer
        >
          {panel === "themes" ? (
            <ThemeStudio
              active={activeTheme}
              custom={state.customThemes}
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
            />
          ) : panel === "translator" ? (
            <TranslatorPanel initial={input} preferences={languages} onPreferences={updateLanguages}
              providerKey={state.settings.apiKey || (provider === "gemini" ? providerKey ?? "" : "")}
              onUse={text => { setInput(text.slice(0, 12000)); closePanel(); }} />
          ) : panel === "files" ? (
            <FileLibrary signedIn={!!account} disabled={!!busyId || attachments.uploading} onAttach={file => {
              const attached = attachments.attachExisting(file);
              if (attached) closePanel();
            }} onDelete={id => {
              attachments.remove(id);
              setState(current => ({ ...current, conversations: current.conversations.map(chat => ({ ...chat, messages: chat.messages.map(message => ({ ...message, assets: message.assets?.filter(file => file.id !== id) })) })) }));
            }} />
          ) : panel === "account" ? (
            <AccountPanel account={account} replying={!!busyId} onSignIn={view => {
              if (abortRef.current) abortRef.current.abort();
              enterAccount(view);
              notice("Your Orbit email is verified.");
            }} onSignOut={signOut} />
          ) : (
            <DeveloperPanel
              settings={state.settings}
              onChange={updateSettings}
              onNotice={notice}
              openAI={provider === "openai"}
              onAccount={browserOnly ? undefined : () => openPanel("account")}
              accountControls={account ? <ProviderControls account={account} active={provider} onActive={selectProvider} onProviders={setProviders} onSessionKey={setProviderKey} /> : undefined}
            />
          )}
        </Dialog>
      )}
      {projectDraft && (
        <Dialog title="Move to project" subtitle="Group related conversations. Leave the project name empty to remove it from a project." onClose={() => setProjectDraft(null)}>
          <form className="drawer-content account-form" onSubmit={event => {
            event.preventDefault();
            updateConversation(projectDraft.chatId, chat => ({ ...chat, project: projectDraft.name.trim() || undefined }));
            setProjectDraft(null);
          }}>
            <label className="field-label" htmlFor="orbit-project-name">Project name</label>
            <input id="orbit-project-name" className="field" list="orbit-projects" maxLength={60} value={projectDraft.name} onChange={event => setProjectDraft({ ...projectDraft, name: event.target.value })} />
            <datalist id="orbit-projects">{Array.from(new Set(state.conversations.flatMap(chat => chat.project ? [chat.project] : []))).map(name => <option key={name} value={name} />)}</datalist>
            <button className="primary-button">Save project</button>
          </form>
        </Dialog>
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
