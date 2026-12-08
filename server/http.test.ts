import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { workspaceFrom } from "../src/lib/account";
import { defaultState } from "../src/lib/storage";
import { createOrbitServer } from "./http";
import { checkProvider, respondWithProvider } from "./providers";
import { openStore } from "./store";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(cleanup.splice(0).map(close => close()));
});

const origin = "https://orbit.example";
const admin = "admin@example.com";
const alice = "alice@example.com";
const bob = "bob@example.com";

async function fixture() {
  const store = openStore(":memory:", "test-secret-for-email-code-hash");
  const mail = new Map<string, string>();
  const check = vi.fn(async () => {});
  const respond = vi.fn<typeof respondWithProvider>(async (request, provider) => {
    if (request.messages.at(-1)?.content === "fail") throw new Error("Provider unavailable.");
    request.onStatus("Generating reply");
    request.onText("Orbit");
    request.onText("Orbit says hi.");
    return { text: "Orbit says hi.", sources: [], debug: { model: provider ?? request.settings.model, mode: provider ? "live" : "demo", provider: provider ?? undefined, latency: 16, wikipedia: false, tools: 0 } };
  });
  const server = createOrbitServer({ store, origin, adminEmails: [admin], check, respond, sendCode: async (email, code) => { mail.set(email, code); } });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  cleanup.push(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    store.close();
  });
  function request(path: string, method = "GET", data?: unknown, cookie = "", requestOrigin = origin) {
    return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${path}`, {
      method, headers: { Origin: requestOrigin, Cookie: cookie, ...(data ? { "Content-Type": "application/json" } : {}) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function signIn(email: string) {
    const codeRequest = await request("/auth/request", "POST", { email });
    expect(codeRequest.status).toBe(200);
    const verified = await request("/auth/verify", "POST", { email, code: mail.get(email) });
    expect(verified.status).toBe(200);
    const cookie = verified.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly; SameSite=Strict");
    expect(cookie).toContain("Secure");
    return { cookie: cookie.split(";")[0], account: (await verified.json()).account };
  }
  return { request, signIn, mail, check, respond };
}

describe("Orbit account server", () => {
  it("requires email possession, rejects cross-origin mutations, and ends sessions on sign-out", async () => {
    const { request, signIn, mail } = await fixture();
    expect(await (await request("/account")).json()).toEqual({ account: null });
    expect((await request("/auth/request", "POST", { email: alice }, "", "https://other.example")).status).toBe(403);
    expect((await request("/plan", "POST", { action: "pro" })).status).toBe(401);
    expect((await request("/auth/request", "POST", { email: alice })).status).toBe(200);
    expect((await request("/auth/verify", "POST", { email: bob, code: mail.get(alice) })).status).toBe(400);
    const wrongCode = mail.get(alice) === "111111" ? "111112" : "111111";
    expect((await request("/auth/verify", "POST", { email: alice, code: wrongCode })).status).toBe(400);
    const user = await signIn(bob);
    expect(user.account).toMatchObject({ email: bob, verified: true, admin: false });
    expect((await request("/auth/verify", "POST", { email: bob, code: mail.get(bob) })).status).toBe(400);
    expect((await request("/auth/logout", "POST", undefined, user.cookie)).status).toBe(200);
    expect(await (await request("/account", "GET", undefined, user.cookie)).json()).toEqual({ account: null });
  });

  it("isolates workspace saves and rejects stale writes, stripping API keys", async () => {
    const { request, signIn } = await fixture();
    const first = await signIn(alice), second = await signIn(bob);
    const workspace = workspaceFrom(defaultState());
    workspace.themeId = "light";
    workspace.settings.thinking = "medium";
    workspace.conversations[0].messages.push({ id: "a", role: "user", content: "Private conversation", timestamp: Date.now() });
    const save = { workspace: { ...workspace, settings: { ...workspace.settings, apiKey: "should-never-be-saved" } }, revision: 0 };
    expect(await (await request("/workspace", "PUT", save, first.cookie)).json()).toEqual({ revision: 1 });
    expect((await request("/workspace", "PUT", save, first.cookie)).status).toBe(409);
    const firstView = (await (await request("/account", "GET", undefined, first.cookie)).json()).account;
    expect(firstView.workspace).toMatchObject({ themeId: "light", settings: { thinking: "medium" } });
    expect(firstView.workspace.conversations[0].messages[0].content).toBe("Private conversation");
    expect(JSON.stringify(firstView)).not.toContain("should-never-be-saved");
    expect((await (await request("/account", "GET", undefined, second.cookie)).json()).account.workspace).toBeNull();
  });

  it("charges successful demo replies, bypasses credits for verified provider keys, and leaves failed replies uncharged", async () => {
    const { request, signIn, check, respond } = await fixture();
    const { cookie } = await signIn(alice);
    const data = (provider: string, content: string, model = "gemini-3.5-flash-lite") => ({ provider, messages: [{ role: "user", content }], settings: { model } });
    async function chat(provider: string, content = "hi", model?: string) {
      const response = await request("/respond", "POST", data(provider, content, model), cookie);
      expect(response.status).toBe(200);
      return (await response.text()).trim().split("\n").map(line => JSON.parse(line));
    }
    expect(await chat("demo")).toMatchObject([{ type: "status" }, { type: "text", value: "Orbit" }, { type: "text", value: " says hi." }, { type: "done", credits: { daily: 9 } }]);
    expect((await chat("demo", "hi", "gemini-3.8-flash")).at(-1)).toMatchObject({ type: "done", credits: { daily: 6 } });
    expect((await chat("demo", "fail")).at(-1)).toMatchObject({ type: "error" });
    expect((await request("/respond", "POST", data("openai", "hi"), cookie)).status).toBe(409);
    for (const provider of ["openai", "gemini"]) {
      const key = `fake-${provider}-api-key-only-for-test`;
      const connection = await request("/provider", "POST", { provider, key }, cookie);
      expect(connection.status).toBe(200);
      expect(await connection.text()).not.toContain(key);
      expect(check).toHaveBeenLastCalledWith(provider, key);
      expect((await chat(provider)).at(-1)).toMatchObject({ type: "done", result: { debug: { provider } }, credits: { daily: 6 } });
      expect(respond).toHaveBeenLastCalledWith(expect.anything(), provider, key);
    }
    expect((await request("/provider", "DELETE", { provider: "openai" }, cookie)).status).toBe(200);
    expect((await request("/respond", "POST", data("openai", "hi"), cookie)).status).toBe(409);
    const { cookie: other } = await signIn(bob);
    expect((await (await request("/account", "GET", undefined, other)).json()).account.providers).toEqual([]);
  });

  it("handles plan changes, top-ups, and admin-only grants with an activity record", async () => {
    const { request, signIn } = await fixture();
    const user = await signIn(alice), staff = await signIn(admin);
    const grant = { email: alice, amount: 70 };
    expect((await request("/admin/grant", "POST", grant, user.cookie)).status).toBe(403);
    expect((await request("/admin/grant", "POST", { ...grant, amount: 0 }, staff.cookie)).status).toBe(400);
    expect(await (await request("/admin/grant", "POST", grant, staff.cookie)).json()).toMatchObject({ email: alice, extra: 70 });
    expect(await (await request("/plan", "POST", { action: "topup" }, user.cookie)).json()).toMatchObject({ credits: { extra: 170 }, ledger: [{ amount: 100 }, { amount: 70 }, { amount: 0 }] });
    expect(await (await request("/plan", "POST", { action: "pro" }, user.cookie)).json()).toMatchObject({ credits: { pro: true, extra: 170 } });
    expect(await (await request("/plan", "POST", { action: "free" }, user.cookie)).json()).toMatchObject({ credits: { pro: false, extra: 170 } });
  });
});

it("verifies OpenAI model access and assembles a Responses API stream", async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response("{}"));
  const encoder = new TextEncoder();
  const events = ['data: {"type":"response.output_text.delta","delta":"Hello "}\n', '\ndata: {"type":"response.output_text.delta","delta":"Orbit"}\n\ndata: {"type":"response.completed"}\n\n'];
  fetchMock.mockResolvedValueOnce(new Response(new ReadableStream({ start(controller) { events.forEach(event => controller.enqueue(encoder.encode(event))); controller.close(); } })));
  vi.stubGlobal("fetch", fetchMock);
  const settings = { ...defaultState().settings, grounding: false };
  const onText = vi.fn();
  const key = "fake-openai-api-key-for-test";
  await checkProvider("openai", key);
  const result = await respondWithProvider({ messages: [{ role: "user", content: "hi", id: "1", timestamp: 0 }], settings, signal: new AbortController().signal, onText, onStatus: vi.fn() }, "openai", key);
  expect(fetchMock.mock.calls[0][0]).toMatch(/api.openai.com\/v1\/models\//);
  expect(fetchMock.mock.calls[1][0]).toBe("https://api.openai.com/v1/responses");
  const payload = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(payload).toMatchObject({ stream: true, store: false, max_output_tokens: settings.maxTokens });
  expect(payload).not.toHaveProperty("temperature");
  expect(onText.mock.calls).toEqual([["Hello "], ["Hello Orbit"]]);
  expect(result).toMatchObject({ text: "Hello Orbit", debug: { provider: "openai", mode: "live" } });
});
