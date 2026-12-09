# Orbit — Your everyday AI

A complete React + TypeScript + Tailwind CSS assistant workspace. All source files live in this single project folder.

## Use the free workspace

Open [Orbit on GitHub Pages](https://rajeshwar01-01.github.io/orbit-ai/). Everyone can use demo chat, Wikipedia lookup, voice, projects, and all themes without an Orbit message allowance. Pages keeps your workspace and saved files in this browser. Connect Gemini to use a live AI model, analyze files, or generate images and documents.

Open the website in Chrome and use its install option to launch Orbit in a standalone window.

1. Click **Daily summary**. Orbit streams a sample planning template.
2. Ask **What is quantum computing?**. With Wikipedia grounding on, Orbit fetches the live article summary and displays the **Wikipedia Source** link below its reply.
3. Open **Theme studio** and select **Clean Light**. Reload to see that the theme and conversation persist in this browser.
4. Open **Developer options** to inspect model controls and grounding. Close the drawer and select **Inspect** under a reply to see latency, model, and tool activity.
5. Select the folder icon next to the chat title to move a conversation into a project. Use the sidebar to filter chats by project.

## Find or report an issue

Use **GitHub issues** in the Orbit sidebar or browse [open issues](https://github.com/Rajeshwar01-01/orbit-ai/issues?q=is%3Aissue+is%3Aopen), [bugs](https://github.com/Rajeshwar01-01/orbit-ai/issues?q=is%3Aissue+is%3Aopen+label%3Abug), and [feature requests](https://github.com/Rajeshwar01-01/orbit-ai/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement). [Report a bug or request a feature](https://github.com/Rajeshwar01-01/orbit-ai/issues/new/choose) using the form for your report.

See [open public issues across Rajeshwar01-01’s repositories](https://github.com/search?q=is%3Aissue+is%3Aopen+is%3Apublic+user%3ARajeshwar01-01&type=issues).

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

Use `npm run build:pages` for GitHub Pages. The repository's `source` branch stores the application source and `main` serves the built files. The Pages build runs in a browser without account or API routes.

## Android

The Android app packages the same browser workspace with Capacitor. Its application ID is `com.rajeshwar.orbitai` and it targets Android API 36. The app requests microphone access when someone starts recording or dictation.

Install Android SDK Platform 36 and a JDK 21 build environment. Run `npm ci` and `npm run android:sync` from the project folder. Open `android/` in Android Studio or use `./gradlew :app:assembleDebug :app:bundleRelease` from that folder. The GitHub Android workflow builds a debug APK for device testing and an unsigned AAB. A Google Play upload uses a release bundle signed with the registered upload key.

No `.env` file is required for Demo mode. To serve the full-stack build locally, run `npm run build` and `npm start`, or run the **Orbit: Start full-stack preview** task. Open [the local preview](http://127.0.0.1:8787/).

## Cloud hosting and accounts

For the standalone Node server, Orbit uses a one-time email code and an HTTP-only session cookie. SQLite persists signed-in projects, conversations, preferences, and files. **Export to Excel** includes a summary, chat history, and historical credit activity where present.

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
| `ORBIT_OPENAI_IMAGE_MODEL` | Optional OpenAI image model override. Defaults to `gpt-image-2.6-flare`. |
| `ORBIT_GEMINI_API_KEY` | Optional server-side key that enables Gemini for verified accounts without a personal key. Configure Gemini text and image access on that Google project. |

Deploy `dist` and the server bundle together. Run `npm ci`, `npm run build`, `npm run build:server`, then `npm run serve`. Use one Node instance with durable storage and an HTTPS reverse proxy that passes streamed responses through. Static hosts continue to support the guest demo. A signed-in session keeps a verified provider key in server memory until disconnect, sign-out, expiry, or restart. Keys stay out of account snapshots and Excel files.

## Dictate, attach, create, and share

- **Dictate** captures raw microphone audio and runs the multilingual Whisper Tiny model on this device. Pick a **Speech language**, speak, and select **Stop and transcribe**. The first use downloads about 45 MB. **Record audio** attaches the raw recording as a mono PCM WAV file. Use HTTPS or localhost and allow microphone access. **Speak response** reads a reply aloud.
- **Translator** accepts text, microphone audio, or an audio clip. Choose the source and target from the language menus, review any transcript, then select **Translate**. Browser language packs support pairs available in compatible browsers. The optional offline model adds 100 languages and downloads about 640 MB the first time. Gemini is an alternative when you supply a personal key. Language preferences are saved in this browser. [Chrome Translator API](https://developer.chrome.com/docs/modern-web-guidance/guides/built-in-ai/translator) · [Whisper Tiny](https://huggingface.co/Xenova/whisper-tiny) · [M2M100](https://huggingface.co/Xenova/m2m100_418M)
- **Attach files** accepts PDF, PNG, JPG, WebP, TXT, Markdown, CSV, JSON, and WAV. Up to four files and 12 MB fit in a request. Each file can be up to 5 MB, with a 96 KB limit on text files. Orbit passes relevant conversation attachments to the selected AI provider as reference material.
- **Generate image** uses Gemini 3.1 Flash Image or the configured OpenAI image model. Attach images when you want the model to use reference images. Image-generation requests can also start with a prompt such as “Create an image of a mountain village.” [Google image generation](https://aistudio.google.com/models/nano-banana) · [OpenAI Images API](https://developers.openai.com/api/reference/resources/images)
- **Create file** produces downloadable Markdown, plain text, or CSV. Name the format in the prompt when relevant. Generated files appear under the response with download and share controls.
- **Cloud files** lists files saved by a verified account and lets you attach them to new conversations. Files and conversations persist on the configured server volume. The library allows up to 250 files or 100 MB per account. The share control creates a seven-day public download link for a selected file. Creating a new link or deleting the file invalidates the old link.

Guests can attach and generate files with a personal Gemini key. Their files stay in the current browser unless they share or download them. Verified accounts can use personal Gemini or OpenAI keys, or hosted Gemini when the server key is configured. Keep the SQLite file on persistent storage for cross-device access.

## Implemented modules

| Module                                                                | Main source                         |
| --------------------------------------------------------------------- | ----------------------------------- |
| Workspace, projects, conversations, and persistence                  | `src/App.tsx`                       |
| Chat composer, model picker, quick actions                            | `src/components/Composer.tsx`       |
| Markdown, timestamps, copying, speech, source badges, debug inspector | `src/components/MessageCard.tsx`    |
| Gemini SSE streaming and Wikipedia function-call loop                 | `src/lib/assistant.ts`              |
| Live Wikipedia summary REST connector                                 | `src/lib/wikipedia.ts`              |
| Theme presets, color contrast, JSON validation                        | `src/lib/themes.ts`                 |
| Theme Studio, live preview, saved themes, JSON import/export          | `src/components/ThemeStudio.tsx`    |
| Model settings, persona, grounding, BYOK                              | `src/components/DeveloperPanel.tsx` |
| Cloud file library, downloads, and sharing                            | `src/components/Files.tsx`          |
| Speech recognition and graceful browser fallback                      | `src/hooks/useVoice.ts`             |
| Local workspace storage and legacy data migration                     | `src/lib/storage.ts`                |
| Responsive styles and Tailwind integration                            | `src/styles.css`, `vite.config.ts`  |

## Connect Gemini or OpenAI

1. Open **Developer options** from the sidebar or enable **Developer mode** in the header.
2. Sign in to Orbit for the cloud workspace. In **AI provider**, choose Gemini or OpenAI and enter a personal API key. Orbit validates access before enabling it. Guests can use a personal Gemini key from Developer options.
3. Choose `gemini-3.5-flash-lite` (default) or `gemini-3.8-flash` and adjust the thinking level, token limit, and system instructions. Orbit migrates earlier selections to Google’s [recommended replacements for Gemini 2.5](https://aistudio.google.com/docs/deprecations).
4. Leave knowledge grounding on to let Orbit fetch Wikipedia automatically. Direct factual prompts use a topic detector; Gemini can also call the `search_wikipedia` tool.

Gemini uses the [`streamGenerateContent` endpoint](https://ai.google.dev/api/generate-content) with Wikipedia function calls. OpenAI uses the [streaming Responses API](https://developers.openai.com/api/docs/guides/streaming-responses). Use an OpenAI Platform API key for ChatGPT models. The provider’s own quota and billing apply, and Orbit email verification is independent of either API connection.

When Wikipedia is enabled, questions such as **“What is quantum computing?”** fetch `https://en.wikipedia.org/api/rest_v1/page/summary/Quantum_computing` and show an article source badge. Missing, ambiguous, or unavailable articles display a notice without breaking the conversation.

## Demo behavior

Demo mode intentionally returns clearly labeled sample answers for writing, coding, planning, and general questions. Factual knowledge questions can still use **live Wikipedia summaries**. Demo responses do not pretend to have access to news, your calendar, or personal data. Gemini settings and the custom persona take effect in live mode.

## Free workspace and model access

Orbit has no subscriptions, upgrades, ads, or daily chat or search allowances. Voice, themes, projects, and file tools are free. Live AI usage is subject to the provider’s limits and billing, which can vary by model.

## Themes and saved state

All four built-in themes are available to everyone. Theme Studio lets you preview five colors, choose sharp/rounded/pill bubbles, save custom themes, and copy or import validated JSON codes. Imported names and hex colors are validated before use.

Guest conversations, credits, model settings, legacy Gemini key, and themes use `localStorage` under **`orbit.workspace.v1`**. The sidebar downloads an Excel backup in either mode. Clearing browser storage resets the guest workspace. Unsaved custom color previews revert when the drawer closes.

In the guest Gemini flow, the key is stored in the browser and requests go directly to Google and Wikipedia. A signed-in Orbit connection keeps the provider key in server memory for the session.

## Voice and accessibility

Voice input uses `SpeechRecognition` / `webkitSpeechRecognition` where supported. Use Chrome or Edge on HTTPS or localhost and allow microphone access when your browser asks. Text-to-speech uses `speechSynthesis`. Speech recognition may use the browser vendor’s speech service.

The layout supports phones, tablets, and desktops, keyboard operation, labeled inputs, modal focus trapping, Escape to close dialogs, reduced-motion preferences, and readable Markdown. Press **Ctrl/Cmd+K** for a new conversation and **Shift+Enter** for a new line.

## Verification

`npm test` covers local chat, themes, credit rules, Wikipedia, Gemini streaming, verified email sign-in, account isolation, simulated plan changes, administrator grants, provider key validation, OpenAI streaming, and Excel export. The integration suite uses simulated mail and provider responses.

### Tests to add next

| Priority | Test | Expected result |
| -------- | ---- | --------------- |
| 1 | Browser test for chat, Stop, and provider failure | The assistant updates as it streams. Stopping or failing clears the busy state. |
| 2 | Browser tests for custom theme import, persistence, and isolated visitor sessions | Valid JSON survives reload. Invalid JSON shows an error and keeps the active theme. A fresh browser profile starts with an empty conversation list. |
| 3 | Authorized live email, Gemini, and OpenAI smoke tests | Sign-in codes reach an email inbox, both connected providers stream with real API keys, and Demo mode remains available. |
| 4 | Voice and accessibility checks on supported browsers and phones | Allowing the microphone transcribes speech, denying it produces a usable message, and the speech control starts and stops playback. Verify the on-screen keyboard, focus order, Escape, and dialog labels. |

Live Gemini and physical microphone access have not been verified with a real key and device permissions.
