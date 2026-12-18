# Voice agent for EspoCRM: technical notes

Mark Beavis · markbeavis@orcon.net.nz · December 2026 · Source: [github.com/avjaz/espocrm-voice-agent](https://github.com/avjaz/espocrm-voice-agent)

## What it does

One workflow, end to end, on the public EspoCRM demo: _"I want to call someone from &lt;company&gt;."_ The agent finds the account (and asks which one if there are several), picks the contact, opens **Schedule Call**, fills it in (planned, outbound, 15 minutes unless told otherwise), reads the form back and saves only after a spoken yes. It then re-reads the saved call through the CRM's API, opens the calendar on that day and highlights the entry. You watch the real browser the whole time, and you can talk over the agent to correct it or ask a question.

## Stack

| Part        | Choice                                                                                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language    | TypeScript (strict), Node. Unit tested with Vitest at 100% line and branch coverage per file; collaborators injected and mocked by type.                                                  |
| Agent model | Claude Haiku 5.5 through the Anthropic Messages API, with tool use. A hand-written tool loop (not a framework) so interruptions can be handled between steps. Prompt caching on.          |
| Browser     | Playwright driving headless Chromium on the server, logged in to the demo as the shared user.                                                                                             |
| Viewing     | Chrome DevTools Protocol screencast (`Page.startScreencast`), JPEG frames pushed to the page over a websocket.                                                                            |
| Voice       | The browser's own Web Speech API: `SpeechRecognition` for speech to text, `speechSynthesis` for text to speech. Push to talk (hold Space).                                                |
| Server      | Fastify 5 with a websocket per session; zod validates every message and tool input; pino for logs.                                                                                        |
| Hosting     | Google Cloud Run: one container (Microsoft's Playwright image plus the Node server), one session at a time, 15-minute session limit, scales to zero. The API key lives in Secret Manager. |

Why this mix: the brief is a prototype, so I kept the running cost near zero. Browser speech is free, and Haiku costs well under a cent a session. The cost is voice quality and Chrome being the best browser for it; a realtime speech model would be the first upgrade.

## How it fits together

```
Reviewer's Chrome                     Cloud Run container
 mic ─ SpeechRecognition ─ text ──ws──▶ Conversation (Claude tool loop)
 speaker ◀─ speechSynthesis ◀─ text ──ws──┤        │ tool calls
 <img> ◀──────── JPEG frames ───────ws──┤        ▼
                                        Tool layer ─▶ CRM pages ─▶ Playwright ─▶ Chromium
                                                                         └─ CDP screencast
```

## How the agent reads the interface

The model never sees screenshots or raw HTML. It sees the results of nine typed tools, and each tool reads the interface in whichever way is most reliable for that step:

- **The CRM's own network traffic.** When the agent searches or opens an account, it acts on the page like a person would (type in the search box, press Enter, click the link) and captures the JSON response that the page itself requests. So the list of matches and contacts is exactly what the screen is about to show, with ids, without scraping table cells.
- **Form fields as displayed.** `read_back` reads the Schedule Call inputs straight from the page (name, start date and time, end, duration, attendees). The agent reads back what the screen says, not what it thinks it typed, and the server flags any field that differs from what was asked for.
- **The API after saving.** After Save, the call is fetched through EspoCRM's in-page API client (the logged-in session) and every field is compared with the request. Only then does the agent say it's done.

Selectors live in one map, found by inspecting the demo; searches always go by name because other people use the same demo and records come and go.

## How it acts on the interface

- Tools: `find_accounts`, `open_account`, `open_call_form`, `set_contact`, `set_start`, `set_duration`, `read_back`, `save_call`, `cancel_call_form`. Each does one visible thing in the real UI: clicks, typing key by key into the attendee autocomplete, choosing from dropdowns, then waiting for the page to show the change before returning.
- A server-side session state tracks which screen is open, so a tool called at the wrong moment returns a plain error the model can recover from, instead of clicking blindly.
- Browser actions run one at a time through a queue, so a correction can't race a click already in progress.

## Safety around Save

Saving is enforced in code, not left to the prompt. `save_call` is refused unless the form's current contents were read back, the user has spoken since, and the model quotes the user's words of agreement, which the server checks against what was actually heard. Any change after the read-back means it must read back and ask again.

## Interruptions and corrections

- **In the browser:** pressing to talk stops the agent's speech immediately and drops whatever is left of that reply; it stays silent until the server has the new words.
- **On the server:** new words are queued and join the very next model request, marked as an interruption. A tool already running finishes (half a click is worse than a finished one); tools still queued in that reply are held back and reported to the model as "not run", so it never claims a step happened when it didn't.
- **In the prompt:** answer the question first, then say where things stand; change only the field that was corrected; ask one short question when a change is unclear; if the call is already saved, say so and offer to make a new one.

## Latency

A turn is speech recognition, a Haiku call and a browser step. To keep it from feeling dead, the agent says a short line as each browser step starts ("Looking up Irving."), which brought the first words back from about 4.7 s to about 1.1 s in testing.

## Known limits

- Best in Chrome; Firefox has no speech recognition. Voice quality is the browser's.
- Push to talk rather than open-mic barge-in, to stop the agent hearing itself through speakers.
- Times are UTC, as the demo shows them. One reviewer at a time; others get a "busy" message.
- The demo is shared and reset daily, so test records may disappear.
