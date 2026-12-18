# Voice agent for EspoCRM

A voice agent that operates the [EspoCRM public demo](https://demo.us.espocrm.com/) in a real
browser while you watch. Built as a prototype for a job application.

**Workflow: "I want to call someone from &lt;company&gt;."** The agent finds the account (and asks
which one if there are several), picks the contact, fills in **Schedule Call** (planned, outbound,
15 minutes unless told otherwise), reads it back and saves only after a spoken yes. It then checks
the saved call through the CRM's API and highlights it on the calendar. You can talk over it at
any point to correct a detail or ask a question.

- **Technical notes (PDF):** [technical-notes.pdf](https://cedric-voice-25911986742.us-central1.run.app/technical-notes.pdf),
  source in [`docs/technical-notes.md`](docs/technical-notes.md). Stack, how the agent reads and
  acts on the interface, Save safety, interruptions and known limits.
- **Live demo:** hosted on Google Cloud Run behind an access token, so the link isn't published
  here.

## Stack

TypeScript (strict) on Node · Claude Haiku 5.5 with tool use (Anthropic Messages API) · Playwright
and headless Chromium · Chrome DevTools screencast over a websocket · the browser's Web Speech API
for speech in and out · Fastify · zod · pino · Vitest · Google Cloud Run.

```
Reviewer's Chrome                     Server (one container)
 mic ─ SpeechRecognition ─ text ──ws──▶ Conversation (Claude tool loop)
 speaker ◀─ speechSynthesis ◀─ text ──ws──┤        │ tool calls
 <img> ◀──────── JPEG frames ───────ws──┤        ▼
                                        Tool layer ─▶ CRM pages ─▶ Playwright ─▶ Chromium
                                                                         └─ CDP screencast
```

## Run it locally

Needs Node 22+, pnpm and an Anthropic API key.

```sh
pnpm install
make browsers                                   # downloads Chromium for Playwright (once)
echo 'ANTHROPIC_API_KEY=...' > .env             # never committed
make serve                                      # http://localhost:8080, open it in Chrome
```

Hold Space to talk. `make chat` runs the same agent as a typed chat in the terminal, with a
visible browser.

| Variable               | Default                       | Meaning                                      |
| ---------------------- | ----------------------------- | -------------------------------------------- |
| `ANTHROPIC_API_KEY`    |                               | Required for the agent.                      |
| `AGENT_MODEL`          | `claude-haiku-5-5`            | Model that chooses the tools.                |
| `ACCESS_TOKEN`         | empty                         | If set, the page must be opened with `?k=…`. |
| `SESSION_MINUTES`      | 15                            | Hard limit per session.                      |
| `SESSION_IDLE_MINUTES` | 3                             | Ends a session nobody is talking to.         |
| `HEADLESS`             | `false` (`true` for `serve`)  | Show or hide the server's browser.           |
| `ESPO_BASE_URL`        | `https://demo.us.espocrm.com` | The CRM.                                     |
| `PORT`                 | 8080                          | HTTP port.                                   |

## Commands

```sh
make test    # prettier, eslint (type-aware), tsc strict-plus, vitest with 100% per-file coverage
make it      # live tests against the public demo; dry runs only, saves nothing
make serve   # the voice page and session server
make chat    # typed chat with the agent in the terminal
make notes   # rebuild public/technical-notes.pdf from docs/technical-notes.md

# The browser layer on its own, no model: a dry run in a visible browser
pnpm smoke --company "Irving's Sport Goods" --contact Joseph
pnpm smoke --company "Irving's Sport Goods" --contact Joseph --at 2026-12-18T15:00:00Z --minutes 30 --save --keep-open
```

## Deploy (Cloud Run)

The `Dockerfile` builds on Microsoft's Playwright image. The API key and access token come from
Secret Manager:

```sh
gcloud run deploy <service> --source . --region <region> --max-instances 1 --concurrency 10 \
  --memory 2Gi --cpu 2 --timeout 1200 --execution-environment gen2 --allow-unauthenticated \
  --set-secrets ANTHROPIC_API_KEY=anthropic-api-key:latest,ACCESS_TOKEN=access-token:latest
```

One instance means one CRM browser, so one session at a time; others get a "busy" message.

## Design choices

- **Do it on screen, read the facts from the data.** Every action goes through the visible UI so a
  viewer watches it happen. What the agent reads comes from the data behind the screen: the API
  responses the page itself loads, the form fields as displayed, and EspoCRM's in-page API client
  for the saved call. That avoids misreading a half-rendered screen.
- **No early "done".** The form is read back and checked before Save; afterwards the stored call is
  fetched and compared field by field before the agent says it's done.
- **Save is enforced in code.** `save_call` is refused unless the current form was read back and
  the model quotes the user's yes, checked against what was actually heard.
- **Interruptions.** Pressing to talk cuts the agent off and drops the rest of its reply. On the
  server, a running browser step finishes, queued steps are held back and reported as not run, and
  the new words go into the next model request marked as an interruption.
- **Ask, don't guess.** Several matches or none become questions. Name matching ignores case and
  apostrophes, because speech-to-text often turns "Irving's" into "Irvings".
- **It's a shared demo on UTC.** Everyone is logged in as the same user and other people change
  records, so the agent searches by name every time and never relies on stored ids. Times are UTC,
  as the CRM shows them.

## Layout

```
src/
  browser/      PageDriver port, Playwright adapter, CDP screencast
  espo/         selectors, UTC time formats, page classes (search, account, form, calendar, records)
  mapping/      zod-validated mappers from EspoCRM JSON to domain types
  flows/        name matching, form and saved-call checks, failure messages
  agent/        the nine tools, session state, Save guard, serial dispatcher
  conversation/ Claude tool loop, system prompt, interruption handling
  server/       Fastify server, websocket protocol, session gate
  web/          the voice page (bundled to public/app.js)
  entrypoints/  serve, chat, smoke run, notes PDF
docs/           technical notes (Markdown source of the PDF)
public/         the page, styles and the built PDF
tests/          unit tests mirroring src (typed mocks only), live integration tests
```
