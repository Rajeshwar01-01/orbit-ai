import { useState } from "react";
import {
  Plus,
  Search,
  MessageSquare,
  Palette,
  SlidersHorizontal,
  Sparkles,
  X,
  Trash2,
  ChevronDown,
  Check,
  Pencil,
  Download,
  BadgeCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import type { Conversation, Panel } from "../types";
import { OrbitMark } from "./Brand";

interface Props {
  conversations: Conversation[];
  activeId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPanel: (p: Panel) => void;
  onUpgrade: () => void;
  pro: boolean;
  open: boolean;
  onClose: () => void;
  onExport: () => void;
  accountEmail?: string;
}
export function Sidebar(p: Props) {
  const [search, setSearch] = useState("");
  const [renaming, setRenaming] = useState("");
  const [title, setTitle] = useState("");
  const history = p.conversations
    .filter(
      (c) =>
        c.messages.length &&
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
            p.onNew();
            p.onClose();
          }}
        >
          <Plus size={18} /> New conversation <kbd>⌘ K</kbd>
        </button>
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
          <button className="nav-item" onClick={() => { p.onPanel("plans"); p.onClose(); }}><Wallet size={18} /> Plans and credits</button>
        </div>
        <div className="upgrade-card">
          <div>
            <Sparkles size={18} />
            <strong>
              {p.pro ? "You’re in your Pro era" : "A little more possibility"}
            </strong>
          </div>
          <p>
            {p.pro
              ? "Unlimited curiosity. All yours."
              : "More power. Fewer limits. Your Orbit."}
          </p>
          <button onClick={p.onUpgrade}>
            {p.pro ? "Manage plan" : "Explore Orbit Pro"}
            <span>{p.pro ? "PRO" : "$9.99/mo"}</span>
          </button>
        </div>
        <button className="profile profile-button" onClick={() => { p.onPanel("account"); p.onClose(); }}>
          <div className="avatar">{p.accountEmail?.[0].toUpperCase() ?? <UserRound size={15} />}</div>
          <div>
            <strong>{p.accountEmail ?? "Sign in to Orbit"}</strong>
            <span>{p.accountEmail ? "Orbit account" : "Local workspace"}</span>
          </div>
          {p.accountEmail ? <BadgeCheck className="profile-verified" size={17} aria-label="Verified email" /> : <span className="profile-local"><span /> Local</span>}
        </button>
      </aside>
    </>
  );
}
