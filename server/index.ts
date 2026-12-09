import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createOrbitServer } from "./http";
import { openStore } from "./store";

const env = process.env;
const port = Number(env.ORBIT_PORT || "8787");
const url = new URL(env.ORBIT_ORIGIN || `http://127.0.0.1:${port}`);
const origin = url.origin;
const database = resolve(env.ORBIT_DB_PATH || ".orbit-data/orbit.sqlite");
const mailKey = env.ORBIT_RESEND_API_KEY || env.RESEND_API_KEY;
const from = env.ORBIT_MAIL_FROM;
const secret = env.ORBIT_AUTH_SECRET;
const hostedGemini = env.ORBIT_GEMINI_API_KEY?.trim();
if (mailKey && from && (!secret || secret.length < 32)) throw new Error("Set ORBIT_AUTH_SECRET to at least 32 random characters before enabling email sign-in.");
if (mailKey && from && url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Use an HTTPS ORBIT_ORIGIN for public email sign-in.");
mkdirSync(dirname(database), { recursive: true });
const store = openStore(database, secret || randomBytes(32).toString("hex"));
const server = createOrbitServer({
  store, origin, staticDir: "dist", adminEmails: env.ORBIT_ADMIN_EMAILS?.split(",").map(value => value.trim()).filter(Boolean),
  hostedGemini: hostedGemini ? { key: hostedGemini } : undefined,
  sendCode: mailKey && from ? async (email, code) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${mailKey}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ from, to: [email], subject: "Your Orbit sign-in code", text: `Your Orbit sign-in code is ${code}. It expires in 10 minutes and can be used once. If you did not request it, you can ignore this email.` }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error("Email delivery failed.");
  } : undefined,
});
server.listen(port, env.ORBIT_HOST || "127.0.0.1", () => console.log(`Orbit is serving ${origin}${mailKey && from ? "" : " (email sign-in disabled)"}`));
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => server.close(() => { store.close(); process.exit(0); }));
