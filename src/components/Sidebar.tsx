import { useState } from "react";
import {
  Plus,
  Search,
  MessageSquare,
  Palette,
  SlidersHorizontal,
  X,
  Trash2,
  ChevronDown,
  Check,
  Pencil,
  Download,
  BadgeCheck,
  UserRound,
  Cloud,
  FolderOpen,
  Languages,
  CircleHelp,
} from "lucide-react";
import type { Conversation, Panel } from "../types";
import { OrbitMark } from "./Brand";

interface Props {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: (project?: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPanel: (p: Panel) => void;
  open: boolean;
  onClose: () => void;
  onExport: () => void;
  accountEmail?: string;
  browserOnly: boolean;
}
export function Sidebar(p: Props) {
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");
  const projects = Array.from(new Set(p.conversations.flatMap(chat => chat.project ? [chat.project] : []))).sort();
  const selectedProject = projects.includes(project) ? project : "";
  const [renaming, setRenaming] = useState("");
  const [title, setTitle] = useState("");
  const history = p.conversations
    .filter(
      (c) =>
        c.messages.length && (!selectedProject || c.project === selectedProject) &&
        (c.title.toLowerCase().includes(search.toLowerCase()) ||
          c.messages.some((m) =>
            m.content.toLowerCase().includes(search.toLowerCase()),
          )),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const select = (id: string) => {
    p.onSelect(id);
    p.onClose();
  };
  return (
    <>
      {p.open && <div className="sidebar-scrim" onClick={p.onClose} />}
      <aside
        className={`sidebar ${p.open ? "sidebar-open" : ""}`}
        aria-label="Workspace navigation"
      >
        <div className="brand">
          <div className="brand-logo">
            <OrbitMark />
          </div>
          <span>
            orbit<span className="brand-period">.</span>
          </span>
          <button
            className="icon-button mobile-close"
            onClick={p.onClose}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <button
          className="new-chat"
          onClick={() => {
            p.onNew(selectedProject || undefined);
            p.onClose();
          }}
        >
          <Plus size={18} /> New conversation <kbd>⌘ K</kbd>
        </button>
        {!!projects.length && <label className="orbit-project-filter"><FolderOpen size={15} aria-hidden="true" /><select aria-label="Filter by project" value={selectedProject} onChange={event => setProject(event.target.value)}>
          <option value="">All projects</option>{projects.map(name => <option key={name}>{name}</option>)}
        </select></label>}
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Search conversations"
            placeholder="Search conversations"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span>/</span>
        </label>
        <div className="sidebar-section-label">YOUR WORKSPACE</div>
        <button
          className="nav-item active"
          onClick={() => {
            p.onPanel(null);
            p.onClose();
          }}
        >
          <MessageSquare size={18} /> AI assistant{" "}
          <span className="small-badge">BETA</span>
        </button>
        <div className="history-heading">
          <span>Recent conversations</span>
          <ChevronDown size={14} />
        </div>
        <div className="history-list">
          {history.length ? (
            history.map((c) => (
              <div
                key={c.id}
                className={`history-item ${p.activeId === c.id ? "selected" : ""}`}
              >
                {renaming === c.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (title.trim())
                        p.onRename(c.id, title.trim().slice(0, 80));
                      setRenaming("");
                    }}
                  >
                    <input
                      autoFocus
                      aria-label="Conversation title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setRenaming("");
                      }}
                    />
                    <button
                      className="icon-button"
                      aria-label="Save conversation title"
                    >
                      <Check size={14} />
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      className="history-title"
                      onClick={() => select(c.id)}
                    >
                      <MessageSquare size={14} />
                      <span>{c.title}</span>
                    </button>
                    <div className="history-actions">
                      <button
                        className="icon-button"
                        aria-label={`Rename ${c.title}`}
                        onClick={() => {
                          setRenaming(c.id);
                          setTitle(c.title);
                        }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${c.title}`}
                        onClick={() => p.onDelete(c.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          ) : (
            <div className="empty-history">
              <div className="history-illustration">
                <MessageSquare size={20} />
                <span />
              </div>
              <p>
                {search
                  ? "No conversations found"
                  : "A fresh space for your ideas"}
              </p>
              <span>
                {search
                  ? "Try another word."
                  : "Your conversations will appear here."}
              </span>
            </div>
          )}
        </div>
        <div className="sidebar-tools">
          <div className="sidebar-section-label">MAKE IT YOURS</div>
          <button
            className="nav-item"
            onClick={() => {
              p.onPanel("themes");
              p.onClose();
            }}
          >
            <Palette size={18} /> Theme studio <span className="new-dot" />
          </button>
          <button
            className="nav-item"
            onClick={() => {
              p.onPanel("developer");
              p.onClose();
            }}
          >
            <SlidersHorizontal size={18} /> Developer options
          </button>
          <button className="nav-item" onClick={p.onExport}>
            <Download size={18} /> Export to Excel
          </button>
          <button className="nav-item" onClick={() => { p.onPanel("translator"); p.onClose(); }}><Languages size={18} /> Translator</button>
          <button className="nav-item" onClick={() => { p.onPanel("files"); p.onClose(); }}><Cloud size={18} /> {p.accountEmail ? "Cloud files" : "Saved files"}</button>
          <a className="nav-item" href="https://github.com/Rajeshwar01-01/orbit-ai/issues?q=is%3Aissue+is%3Aopen" target="_blank" rel="noopener noreferrer">
            <CircleHelp size={18} /> GitHub issues
          </a>
        </div>
        {!p.browserOnly && <button className="profile profile-button" onClick={() => { p.onPanel("account"); p.onClose(); }}>
          <div className="avatar">{p.accountEmail?.[0].toUpperCase() ?? <UserRound size={15} />}</div>
          <div>
            <strong>{p.accountEmail ?? "Sign in to Orbit"}</strong>
            <span>{p.accountEmail ? "Orbit account" : "Local workspace"}</span>
          </div>
          {p.accountEmail ? <BadgeCheck className="profile-verified" size={17} aria-label="Verified email" /> : <span className="profile-local"><span /> Local</span>}
        </button>}
      </aside>
    </>
  );
}
