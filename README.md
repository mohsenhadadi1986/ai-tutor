# AI Tutor

When you ask the tutor to teach a topic, it plans a lesson, speaks, draws on a whiteboard, and types and runs code. With no `LLM_API_KEY`, the public demo plays a coherent Python lesson: a `/hello` JSON endpoint, a query parameter, then a “now you try” exercise.

**Tech stack:** Angular 21 · Spring Boot 3.5 / Java 21 · PostgreSQL · Docker

## Live demo

[tutor.ai-eos.it](https://tutor.ai-eos.it) is the public demo. It is password-protected with nginx Basic Auth at the reverse proxy and runs in **mock mode** (no `LLM_API_KEY` or `TTS_API_KEY`). Ask Mohsen for the credentials. Do not put a live API key on that host until app-level auth and rate limiting exist.

## Screenshots

Mock mode (no LLM/TTS keys): a Python HTTP-API lesson. The tutor draws the request flow, types `examples/hello_api.py`, runs it, and shows status 200 plus a JSON body in the terminal.

![Whiteboard: request to handler to JSON](docs/screenshots/ui-python-demo-whiteboard.png)

![Editor: hello_api.py](docs/screenshots/ui-python-demo-editor.png)

![Terminal after Run: 200 OK and JSON](docs/screenshots/ui-python-demo-terminal.png)

![Browser tab: AI Tutor with custom icon](docs/screenshots/ui-python-demo-tab.png)

![AI Tutor favicon](docs/screenshots/ui-python-demo-favicon.png)

## Run with Docker

```bash
docker compose up --build
```

Open http://localhost:4200, keep or edit **What do you want to learn?**, and press **Teach**. **Interrupt** stops the lesson. **Ask** (typed) or **Mic** interrupts mid-lesson: the frontend sends the question plus a snapshot (last event id, files, board, recent speech) over the same `/ws/lesson` socket. The backend cancels the current stream, answers in context, then continues the remaining plan. When the tutor emits `ask_user`, playback pauses until you type or speak an answer.

Lessons are saved asynchronously to Postgres (topic, event stream, files, and student edits/reviews). **My lessons** lists them so you can reopen one (board, editor, and files come back; zip download still works) or delete it. **Replay** plays the saved events again; uncheck **Speak** to replay without voice. The live `/ws/lesson` path does not wait on the database.

The tutor speaks each `say` line and highlights the current word. With no `TTS_API_KEY`, the browser Web Speech API is used (free; word sync uses `boundary` events). With a key, the backend proxies an OpenAI-compatible `POST /audio/speech` and the player syncs words to audio time. **Mute** and the speed control apply to both. **Interrupt** and **Mic** stop speech immediately.

Browser SpeechRecognition (Web Speech API) is used when the browser provides it. There is always a typed-question fallback. Cloud agents cannot test the microphone; use the typed field or unit-test mocks. Mic permission denied does not pause the lesson; interrupt happens when speech is detected or when you press Ask.

**Use my project** (next to the topic) uploads a `.zip`, picks a folder, or fetches a public GitHub repo. The backend stores the files (Postgres, linked to the lesson), builds a compact index, and feeds relevant snippets to the tutor. Ignored paths include `node_modules`, `target`, `build`, `dist`, and `.git`. Imported files show up in **Files** (read-only until **Your turn**); the tutor can highlight and `editor_type` in them; **Check my code** and the lesson zip include them. Imported code is never executed on the server.

The editor keeps every typed file for the session, with a tutor baseline per file so student edits stay separate. While the tutor is typing, the editor is locked (`Tutor is teaching`). **Your turn** pauses tutor typing and unlocks the editor. After `ask_user` (“now you try…”) or when the lesson is idle, the editor is already unlocked.

**Check my code** sends `{ type: "review", files, diff vs tutor, lastRun }` over `/ws/lesson`. The backend asks the LLM to hint first, then type a fix (`editor_type` + `highlight`) and run again if the file is Python or JS. Running edited code that errors triggers the same review automatically. The mock provider does this deterministically (hints for a missing `/time` or `/square` path, or a broken `/hello` handler).

Switch files from the list beside the editor. After a self-contained snippet, the tutor emits a **run** event: Python runs in-browser via Pyodide (lazy-loaded in a Web Worker), and plain JavaScript/TypeScript runs in a sandboxed worker. Java, Spring Boot, and Angular project files print `not runnable in the browser yet` in the terminal and the lesson continues. There is no server-side execution.

**Run** (on the editor) executes the current file. stdout/stderr show in the xterm.js terminal under the editor. Interrupt cancels an in-flight run. **Download lesson (.zip)** (during or after the lesson) saves those files plus a PDF of the explanation, outline, board text, code, and run output.

The first Python run downloads the Pyodide runtime from jsDelivr (needs network). Later runs reuse it until you start a new lesson.

With no API key, the backend streams a deterministic Python HTTP lesson (`examples/hello_api.py`). It runs in the browser via Pyodide (stdlib only: an in-process handler that prints GET, status, and JSON — the classroom runner cannot keep a listening server). The mock also answers interrupt questions, waits on `ask_user` (including a “now you try” exercise to add `/time` or `/square`), and reviews student edits so Check my code can be tested without a key. If the topic mentions Java or Spring, the opening still teaches that same runnable Python API.

## LLM configuration

Keys stay on the backend. Never put them in the frontend or commit them.

| Variable | Default | Meaning |
| --- | --- | --- |
| `LLM_API_KEY` | empty | If unset, the mock provider is used. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible root (include `/v1`). The backend POSTs `{base}/chat/completions`. |
| `LLM_MODEL` | `gpt-4o-mini` | Model id for that endpoint. |
| `LLM_PROVIDER` | `auto` | `auto` uses the mock when there is no key, otherwise the OpenAI-compatible client. Set `mock` to force the sample lesson. |
| `TTS_API_KEY` | empty | If unset, the frontend uses the browser Web Speech API. |
| `TTS_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible root (include `/v1`). The backend POSTs `{base}/audio/speech`. This is often OpenAI even when chat uses OpenRouter. |
| `TTS_MODEL` | `tts-1` | Speech model id. |
| `TTS_VOICE` | `nova` | Voice id for that endpoint. |
| `TTS_PROVIDER` | `auto` | `auto` uses server TTS when there is a key, otherwise browser fallback. Set `browser` or `none` to force the Web Speech API. |
| `STT_API_KEY` | empty | Optional OpenAI-compatible transcription key. The classroom mic still uses the browser Speech Recognition API. |
| `STT_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible root (include `/v1`). |
| `STT_MODEL` | `whisper-1` | Transcription model id. |
| `STT_PROVIDER` | `auto` | Stored with the same override rules as TTS. `browser` records that intent. |
| `ADMIN_TOKEN` | empty | Protects `GET`/`PUT /api/admin/settings`. Empty disables the admin API. Generate with `openssl rand -base64 32`. |
| `SETTINGS_ENCRYPTION_KEY` | empty | AES-256-GCM key for secrets stored in Postgres. Required to save API keys from the admin page. Generate with `openssl rand -base64 32`. |
| `DB_URL` | `jdbc:postgresql://localhost:5432/aitutor` | JDBC URL. Compose uses `jdbc:postgresql://postgres:5432/aitutor`. |
| `DB_USER` | `aitutor` | Postgres user. |
| `DB_PASSWORD` | `aitutor` | Postgres password (local default only). |
| `WS_ALLOWED_ORIGINS` | `http://localhost:4200,...` | Comma-separated `Origin` headers allowed for `/ws/lesson`. Production example: `https://tutor.ai-eos.it`. |

Copy `.env.example` to `.env` before `docker compose up`, or export the variables. On startup the backend logs LLM and TTS `provider`, the **host** of each base URL, and `model`. It never logs keys.

### Admin settings page

You can set LLM, voice (TTS/STT), and other third-party keys from the browser instead of editing `.env`. Open **http://localhost:4200/admin/settings** (or **API settings** in the classroom gear menu), enter `ADMIN_TOKEN`, and save. The page sends the token in the `X-Admin-Token` header and never sets `Authorization`, so it still works behind HTTP Basic Auth at a reverse proxy. Database values override environment variables; env remains the fallback, so an existing deploy keeps working until you save. Changes apply to the next lesson or TTS request without a restart.

Secrets are stored in Postgres encrypted with AES-256-GCM (`SETTINGS_ENCRYPTION_KEY`). The page only shows whether a secret is set and its last four characters. **Test LLM** asks the model for a tiny TutorEvent JSON lesson and validates it with the same parser as a real lesson (latency, credit/quota, and format errors included). **Test TTS** and **Test STT** still ping their endpoints. Keys are never returned. Infrastructure values (`DB_URL`, `ADMIN_TOKEN`, `SETTINGS_ENCRYPTION_KEY`) are not shown and cannot be saved through this page.

If `SETTINGS_ENCRYPTION_KEY` is missing, non-secret fields can still be saved; saving an API key is rejected with a message that includes `openssl rand -base64 32`. If `ADMIN_TOKEN` is empty, the admin API is disabled. Failed logins are rate-limited.

If `LLM_API_KEY` is set but `LLM_BASE_URL` is not, the default is OpenAI (`https://api.openai.com/v1`). An OpenRouter key against that host returns **401**. Always set the matching base URL, including `/v1`.

Examples:

```bash
# OpenRouter (base URL must include /v1)
export LLM_API_KEY=sk-or-v1-...
export LLM_BASE_URL=https://openrouter.ai/api/v1
export LLM_MODEL=anthropic/claude-sonnet-4

# OpenAI
export LLM_API_KEY=sk-...
export LLM_BASE_URL=https://api.openai.com/v1
export LLM_MODEL=gpt-4o-mini

# Optional quality TTS (same key works on OpenAI). Omit TTS_API_KEY for free browser speech.
export TTS_API_KEY=sk-...
export TTS_BASE_URL=https://api.openai.com/v1
export TTS_MODEL=tts-1
export TTS_VOICE=nova
```

### Cursor-hosted API

Cursor does **not** expose a chat-completions API that this tutor can call. The [Cursor APIs](https://cursor.com/docs/api) cover Cloud Agents, admin, analytics, and related product surfaces. They launch coding agents against a repo; they are not `POST /v1/chat/completions`. A Cursor API key (`crsr_...`) will not work as `LLM_API_KEY` here. Use OpenAI or another OpenAI-compatible endpoint, or leave the key empty for the mock.

## Run locally without Docker

Backend (Java 21, needs Postgres — `docker compose up postgres` is enough):

```bash
cd backend
DB_URL=jdbc:postgresql://localhost:5432/aitutor DB_USER=aitutor DB_PASSWORD=aitutor ./mvnw spring-boot:run
```

Frontend (npm 11.21.1; the dev server proxies `/ws` to port 8080):

```bash
cd frontend
corepack npm@11.21.1 ci
corepack npm@11.21.1 start
```

Open http://localhost:4200.

## Tests

Commands are in `AGENTS.md`. GitHub Actions (`.github/workflows/ci.yml`) runs backend tests, frontend tests and production build, and a `docker compose build` on every push and pull request.

## License

MIT. See [LICENSE](LICENSE). Copyright © 2026 Mohsen Haddadi.
