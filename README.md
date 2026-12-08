# Orbit — Your everyday AI

A complete React + TypeScript + Tailwind CSS assistant workspace. All source files live in this single project folder.

## Try the public demo

Open the earlier [GitHub Pages demo](https://rajeshwar01-01.github.io/orbit-ai/), [AWS demo](https://main.dwm6a1ic56cez.amplifyapp.com/), or [Sites demo](https://orbit-ai-studio-rajeshwar.poeticscone64.chatgpt.site/). Each static deployment starts without an account or API key and keeps its own browser workspace. The full-stack edition described below runs on the Orbit server.

1. Click **Daily summary**. Orbit streams a sample planning template. On a fresh profile, sending it with Gemini 2.5 Flash takes the free balance from **10/10** to **9/10**.
2. Ask **What is quantum computing?**. With Wikipedia grounding on, Orbit fetches the live article summary and displays the **Wikipedia Source** link below its reply.
3. Open **Theme studio** and select **Clean Light**. Reload to see that the theme, conversation, and credits persist in this browser.
4. Open **Developer options** to inspect model controls and grounding. Close the drawer and select **Inspect** under a reply to see latency, model, and tool activity.
5. Select **Upgrade** and then **Try Pro instantly** to see unlimited credits and the ad-free layout. It is a simulated upgrade. Use **Pro active → Switch to Free** to return to the free plan.

## Run in VS Code

Open this **orbit-ai** folder using **File → Open Folder**. Use Node.js 24 or newer with npm installed.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use **Terminal → Run Task → Orbit: Start app** to start it from VS Code. **Ctrl+Shift+B** builds the production app. The `dist` folder is the deployable static site.

```sh
npm run build
npm test
npm run preview
```

No `.env` file is required for Demo mode. To serve the full-stack build locally, run `npm run build` and `npm start`, or run the **Orbit: Start full-stack preview** task. Open [the local preview](http://127.0.0.1:8787/).

## Verified accounts and full-stack hosting

Orbit uses a one-time email code and an HTTP-only session cookie. Signed-in conversations, themes, developer settings, and credits live in an account-scoped SQLite database. Guest history stays in the original browser workspace. **Export to Excel** creates a personal `.xlsx` with Summary, Chat History, and the latest 100 Credit Activity entries. The database remains the source for live balances and history.

Set these server variables in a local `.env` or through your hosting platform.

| Variable | Purpose |
| --- | --- |
| `ORBIT_ORIGIN` | Exact public origin, such as `https://orbit.example.com`. Defaults to `http://127.0.0.1:8787` for local use. For Vite development with an API proxy, use `http://127.0.0.1:5173`. |
| `ORBIT_MAIL_FROM` | Resend sender address on a verified domain. |
| `ORBIT_RESEND_API_KEY` | Resend credential for delivering sign-in codes. |
| `ORBIT_AUTH_SECRET` | At least 32 cryptographically random characters for protecting sign-in codes. |
| `ORBIT_ADMIN_EMAILS` | Optional comma-separated allowlist. Each administrator signs in by verifying the listed address. |
| `ORBIT_DB_PATH` | SQLite path on a persistent writable volume. Defaults to `.orbit-data/orbit.sqlite`. |
| `ORBIT_HOST` / `ORBIT_PORT` | Server bind address and port. Defaults to `127.0.0.1` and `8787`. |
| `ORBIT_OPENAI_MODEL` | Optional model available to the user’s OpenAI API account. Defaults to `gpt-5-mini`. |

Deploy `dist` and the server bundle together. Run `npm ci`, `npm run build`, `npm run build:server`, then `npm run serve`. Use one Node instance with durable storage and an HTTPS reverse proxy that passes streamed responses through. Static hosts continue to support the guest demo. A signed-in session keeps a verified provider key in server memory until disconnect, sign-out, expiry, or restart. Keys stay out of account snapshots and Excel files.

## Implemented modules

| Module                                                                | Main source                         |
| --------------------------------------------------------------------- | ----------------------------------- |
| Workspace, conversations, persistence, credit reservation/refunds     | `src/App.tsx`                       |
| Chat composer, model picker, quick actions                            | `src/components/Composer.tsx`       |
| Markdown, timestamps, copying, speech, source badges, debug inspector | `src/components/MessageCard.tsx`    |
| Gemini SSE streaming and Wikipedia function-call loop                 | `src/lib/assistant.ts`              |
| Live Wikipedia summary REST connector                                 | `src/lib/wikipedia.ts`              |
| Theme presets, color contrast, JSON validation                        | `src/lib/themes.ts`                 |
| Theme Studio, live preview, saved themes, JSON import/export          | `src/components/ThemeStudio.tsx`    |
| Model settings, persona, grounding, BYOK                              | `src/components/DeveloperPanel.tsx` |
| Simulated Pro subscription and credit packs                           | `src/components/Pricing.tsx`        |
| Speech recognition and graceful browser fallback                      | `src/hooks/useVoice.ts`             |
| Daily credit rollover and resilient storage loading                   | `src/lib/storage.ts`                |
| Responsive styles and Tailwind integration                            | `src/styles.css`, `vite.config.ts`  |

## Connect Gemini or OpenAI

1. Open **Developer options** from the sidebar or enable **Developer mode** in the header.
2. Sign in to Orbit and verify the code sent to your email. In **AI provider**, choose Gemini or OpenAI and enter a personal API key. Orbit validates access before enabling it. Static demos also retain the original browser-only Gemini connection.
3. Choose `gemini-3.5-flash-lite` (default) or `gemini-3.8-flash` and adjust the thinking level, token limit, and system instructions. Orbit migrates earlier selections to Google’s [recommended replacements for Gemini 2.5](https://aistudio.google.com/docs/deprecations).
4. Leave knowledge grounding on to let Orbit fetch Wikipedia automatically. Direct factual prompts use a topic detector; Gemini can also call the `search_wikipedia` tool.

Gemini uses the [`streamGenerateContent` endpoint](https://ai.google.dev/api/generate-content) with Wikipedia function calls. OpenAI uses the [streaming Responses API](https://developers.openai.com/api/docs/guides/streaming-responses). Use an OpenAI Platform API key for ChatGPT models. The provider’s own quota and billing apply, and Orbit email verification is independent of either API connection.

When Wikipedia is enabled, questions such as **“What is quantum computing?”** fetch `https://en.wikipedia.org/api/rest_v1/page/summary/Quantum_computing` and show an article source badge. Missing, ambiguous, or unavailable articles display a notice without breaking the conversation.

## Demo behavior

Demo mode intentionally returns clearly labeled sample answers for writing, coding, planning, and general questions. Factual knowledge questions can still use **live Wikipedia summaries**. Demo responses do not pretend to have access to news, your calendar, or personal data. Gemini settings and the custom persona take effect in live mode.

## Credits and monetization

- Free: **10 daily credits**, reset at midnight UTC for accounts and local midnight for guests. Flash-Lite costs 1 credit and 3.8 Flash costs 3 in Demo mode.
- Credit packs: **100 extra credits for a simulated $2.99**. Purchased test credits survive the daily reset.
- Pro: **simulated $9.99/month**, unlimited messages, voice, all themes, and no sponsor placeholder.
- BYOK bypasses Orbit credits. The connected provider applies its own usage limits and billing.
- For accounts the server charges a successful reply and records the change in the credit ledger. In the guest demo, Orbit reserves browser credits and refunds failed or stopped requests.
- Upgrade and top-up buttons apply immediately in test mode. Verified administrators can grant credits by email in **Plans and credits**. All plan and pack prices are simulated.

## Themes and saved state

Midnight Dark and Clean Light are available on Free. Emerald Pro and Cyber Neon unlock with the simulated Pro upgrade. Theme Studio lets you preview five colors, choose sharp/rounded/pill bubbles, save custom themes, and copy or import validated JSON codes. Imported names and hex colors are validated before use.

Guest conversations, credits, model settings, legacy Gemini key, and themes use `localStorage` under **`orbit.workspace.v1`**. The sidebar downloads an Excel backup in either mode. Clearing browser storage resets the guest workspace. Unsaved custom color previews revert when the drawer closes.

In the guest Gemini flow, the key is stored in the browser and requests go directly to Google and Wikipedia. A signed-in Orbit connection keeps the provider key in server memory for the session.

## Voice and accessibility

Voice input uses `SpeechRecognition` / `webkitSpeechRecognition` where supported. Use Chrome or Edge on HTTPS or localhost and allow microphone access when your browser asks. Voice input and **Speak response** unlock with Pro or BYOK. Text-to-speech uses `speechSynthesis`; unavailable features provide a readable fallback. Speech recognition may use the browser vendor’s speech service.

The layout supports phones, tablets, and desktops, keyboard operation, labeled inputs, modal focus trapping, Escape to close dialogs, reduced-motion preferences, and readable Markdown. Press **Ctrl/Cmd+K** for a new conversation and **Shift+Enter** for a new line.

## Verification

`npm test` covers local chat, themes, credit rules, Wikipedia, Gemini streaming, verified email sign-in, account isolation, simulated plan changes, administrator grants, provider key validation, OpenAI streaming, and Excel export. The integration suite uses simulated mail and provider responses.

The public browser demo verified the default free balance, two successful Flash prompts taking it from 10 to 8, a live Wikipedia source badge, persistence of the selected theme and conversation after reload, the simulated Pro upgrade and switch back to Free, and access to developer settings at a 390 px viewport width.

AWS Amplify deployed `orbit-ai` on branch `main` in Mumbai (`ap-south-1`). I opened the AWS URL and verified that **Daily summary** returned a reply and moved a fresh balance from 10 to 9 credits.

### Tests to add next

| Priority | Test | Expected result |
| -------- | ---- | --------------- |
| 1 | Browser test for chat, one-credit and three-credit spending, Stop, and provider failure | The assistant updates as it streams. A successful message costs the correct amount. Stopping or failing refunds the reservation and clears the busy state. |
| 2 | Browser tests for custom theme import, persistence, and isolated visitor sessions | Valid JSON survives reload. Invalid JSON shows an error and keeps the active theme. A fresh browser profile starts with its own conversation history and credits. |
| 3 | Authorized live email, Gemini, and OpenAI smoke tests | Sign-in codes reach an email inbox, both connected providers stream with real API keys, and Demo mode remains available. |
| 4 | Voice and accessibility checks on supported browsers and phones | Allowing the microphone transcribes speech, denying it produces a usable message, and the speech control starts and stops playback. Verify the on-screen keyboard, focus order, Escape, and dialog labels. |

Live Gemini and physical microphone access have not been verified with a real key and device permissions.
