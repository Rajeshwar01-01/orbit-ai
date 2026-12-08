import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { CreditAction, CreditEntry, Credits, Workspace } from "../src/types";

export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type User = { email: string; day: string; daily: number; extra: number; pro: number; workspace: string | null; revision: number };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);
export const SESSION_SECONDS = 60 * 60 * 24 * 7;
const CODE_MS = 10 * 60 * 1000;

export function normalizeEmail(input: unknown) {
  const email = typeof input === "string" ? input.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new RequestError(400, "Enter a valid email address.");
  return email;
}

export function openStore(filename: string, secret: string) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, day TEXT NOT NULL, daily INTEGER NOT NULL DEFAULT 10,
      extra INTEGER NOT NULL DEFAULT 0, pro INTEGER NOT NULL DEFAULT 0, workspace TEXT, revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, digest TEXT NOT NULL, sent INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES users(email), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, email TEXT NOT NULL REFERENCES users(email), at INTEGER NOT NULL, label TEXT NOT NULL, amount INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_email ON ledger(email, id DESC);`);

  function user(email: string): User {
    db.prepare("UPDATE users SET day = ?, daily = 10 WHERE email = ? AND day <> ?").run(today(), email, today());
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as User | undefined;
    if (!row) throw new RequestError(404, "No verified Orbit account was found for that email.");
    return row;
  }

  const creditsOf = (row: User): Credits => ({ date: row.day, daily: row.daily, extra: row.extra, pro: Boolean(row.pro) });
  const codeDigest = (email: string, code: string) => createHmac("sha256", secret).update(`${email}\n${code}`).digest("hex");
  const addEntry = (email: string, label: string, amount: number) => db.prepare("INSERT INTO ledger (email,at,label,amount) VALUES (?,?,?,?)").run(email, Date.now(), label, amount);
  function transaction<T>(operation: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try { const result = operation(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }

  return {
    issueCode(email: string) {
      const issued = Date.now();
      db.prepare("DELETE FROM codes WHERE sent < ?").run(issued - CODE_MS);
      const existing = db.prepare("SELECT sent FROM codes WHERE email = ?").get(email) as { sent: number } | undefined;
      if (existing && issued - existing.sent < 60000) throw new RequestError(429, "Wait one minute before requesting a new code.");
      const code = String(randomInt(100000, 1000000));
      db.prepare("INSERT INTO codes (email,digest,sent) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,sent=excluded.sent,attempts=0").run(email, codeDigest(email, code), issued);
      return code;
    },
    revokeCode(email: string, code: string) { db.prepare("DELETE FROM codes WHERE email = ? AND digest = ?").run(email, codeDigest(email, code)); },
    verifyCode(email: string, code: unknown) {
      if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw new RequestError(400, "Enter the six-digit code from your email.");
      const row = db.prepare("SELECT digest,sent,attempts FROM codes WHERE email = ?").get(email) as { digest: string; sent: number; attempts: number } | undefined;
      if (!row || Date.now() - row.sent > CODE_MS || row.attempts >= 5) throw new RequestError(400, "That code has expired or has too many attempts. Request a new code.");
      if (!timingSafeEqual(Buffer.from(row.digest, "hex"), Buffer.from(codeDigest(email, code), "hex"))) {
        db.prepare("UPDATE codes SET attempts = attempts + 1 WHERE email = ?").run(email);
        throw new RequestError(400, "The code does not match.");
      }
      return transaction(() => {
        db.prepare("DELETE FROM codes WHERE email = ?").run(email);
        db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
        const created = db.prepare("INSERT OR IGNORE INTO users (email, day) VALUES (?, ?)").run(email, today());
        if (created.changes) addEntry(email, "Account verified · Free plan", 0);
        const token = randomBytes(32).toString("base64url");
        db.prepare("INSERT INTO sessions (hash,email,expires) VALUES (?,?,?)").run(digest(token), email, Date.now() + SESSION_SECONDS * 1000);
        return token;
      });
    },
    session(token: string) {
      if (!/^[\w-]{43}$/.test(token)) return undefined;
      const hash = digest(token);
      const session = db.prepare("SELECT email,expires FROM sessions WHERE hash = ? AND expires > ?").get(hash, Date.now()) as { email: string; expires: number } | undefined;
      return session && { ...session, hash };
    },
    logout(hash: string) { db.prepare("DELETE FROM sessions WHERE hash = ?").run(hash); },
    account(email: string) {
      const row = user(email);
      const ledger = db.prepare("SELECT at,label,amount FROM ledger WHERE email = ? ORDER BY id DESC LIMIT 100").all(email) as CreditEntry[];
      return { credits: creditsOf(row), ledger, revision: row.revision, workspace: row.workspace ? JSON.parse(row.workspace) as Workspace : null };
    },
    saveWorkspace(email: string, revision: number, workspace: Workspace) {
      if (!Number.isInteger(revision) || revision < 0) throw new RequestError(400, "Invalid workspace revision.");
      const changed = db.prepare("UPDATE users SET workspace=?, revision=revision+1 WHERE email=? AND revision=?").run(JSON.stringify(workspace), email, revision);
      if (!changed.changes) throw new RequestError(409, "This workspace changed in another tab. Export your changes or reload before saving again.");
      return revision + 1;
    },
    spend(email: string, cost: number) {
      return transaction(() => {
        const row = user(email);
        if (row.pro || !cost) return creditsOf(row);
        if (row.daily + row.extra < cost) throw new RequestError(402, "You’re out of Orbit credits.");
        const daily = Math.min(row.daily, cost);
        db.prepare("UPDATE users SET daily=daily-?, extra=extra-? WHERE email=?").run(daily, cost - daily, email);
        addEntry(email, "Assistant reply", -cost);
        return creditsOf(user(email));
      });
    },
    plan(email: string, action: CreditAction) {
      return transaction(() => {
        const row = user(email);
        if (action === "topup") {
          if (row.extra > 9900) throw new RequestError(400, "This test workspace has reached its credit balance limit.");
          db.prepare("UPDATE users SET extra=extra+100 WHERE email=?").run(email);
          addEntry(email, "Test credit pack", 100);
        } else if (Boolean(row.pro) !== (action === "pro")) {
          db.prepare("UPDATE users SET pro=? WHERE email=?").run(Number(action === "pro"), email);
          addEntry(email, action === "pro" ? "Test Pro activated" : "Switched to Free", 0);
        }
        return creditsOf(user(email));
      });
    },
    grant(email: string, amount: number, actor: string) {
      if (!Number.isInteger(amount) || amount < 1 || amount > 1000) throw new RequestError(400, "Grant between 1 and 1,000 credits per adjustment.");
      return transaction(() => {
        if (user(email).extra + amount > 10000) throw new RequestError(400, "The new balance would exceed 10,000 extra credits.");
        db.prepare("UPDATE users SET extra=extra+? WHERE email=?").run(amount, email);
        addEntry(email, "Administrator credit grant", amount);
        addEntry(actor, `Granted ${amount} credits to ${email}`, 0);
        return creditsOf(user(email));
      });
    },
    close: () => db.close(),
  };
}
