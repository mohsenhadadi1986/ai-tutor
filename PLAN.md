# PLAN.md: AI Tutor (voice + live code + whiteboard + interaction)

## Goal
An AI tutor that, when the user says "teach me X", behaves like an expert human teacher:
- explains with voice
- writes algorithms and diagrams on a whiteboard
- types and runs code live in an editor
- can be interrupted at any moment to ask questions

## Stack
- Frontend: Angular 21 (in /frontend) + Monaco Editor
- Backend: Java Spring Boot 3.5 / Java 21 (in /backend), raw WebSocket for streaming
- Database: PostgreSQL, ONLY for durable storage, async, never in the real-time path
- LLM: OpenAI-compatible chat completions (`LLM_API_KEY` / `LLM_BASE_URL`, OpenAI or OpenRouter), called from the backend only (the API key never reaches the frontend or the repo). Empty key → mock lesson.
- TTS/STT: browser Web Speech API first, optional OpenAI-compatible `POST /audio/speech` when `TTS_API_KEY` is set

## Rules for the agent
1. Do ONE step at a time. Never start the next step.
2. Read AGENTS.md and the relevant existing files first. Do not scan the whole repo.
3. Write a short plan (max 5 lines) before coding.
4. Keep diffs small and focused. Do not rewrite whole files.
5. Write tests, run them, and fix failures yourself.
6. Postgres must never be in the real-time path (audio, events, streaming).
7. The event contract below must not change without my approval.
8. Never commit secrets. Read keys from environment variables.
9. At the end: open a PR with a short summary, how to run it, and how to test it.
10. Keep output concise. No repeated code in explanations.

## Event contract (fixed across all steps)
type is one of: say, board_write, editor_type, highlight, run, ask_user

Common fields: id (string), type, parallelWithPrev (optional boolean).

Per-type fields:
- say: text
- board_write: mode ("text" | "arrow" | "box" | "new_page" | "clear" | "plot" | "draw" | "shape"), content, optional emphasis ("normal" | "formula" | "definition" | "result" | "warning"). `clear` is an alias for `new_page` (a new notebook page; earlier pages are kept). Plot content is JSON: title, xLabel, yLabel, xMin, xMax, series (expr, points, or hline y). Draw/shape content is JSON: title, optional preset, shapes (line, arrow, circle, ellipse, arc, rect, polygon, polyline, point, text, angle) on a 0–100 canvas.
- editor_type: language, code, speed ("auto" or chars per second)
- highlight: lines (array of line numbers)
- run: (no extra fields)
- ask_user: text

Define one shared TypeScript interface (frontend) and one matching Java record (backend).
parallelWithPrev = true means the event runs at the same time as the previous one
(for example speaking while writing on the board).

## Step 1: Orchestrator with mock data (Angular only)
- OrchestratorService with an event queue: sequential execution plus parallel execution (parallelWithPrev)
- interrupt(): stops audio, clears the queue
- EditorService (Monaco): typing animation, line highlight
- AudioService: browser speechSynthesis, exposes start/end and estimated duration
- A static JSON file of events (example: "two-sum" lesson) played by a Play button
- Typing speed is derived from audio duration so typing finishes roughly when speech ends
Acceptance: pressing Play runs speech and code typing together, and highlight works.
Tests: unit tests for queue order, parallel execution, and interrupt.

## Step 2: Whiteboard
- BoardService: animated handwriting-style text, arrows, boxes (SVG or Canvas)
- Handle the board_write event
Acceptance: in the static lesson, something is written on the board while the voice speaks.

## Step 3: Code execution
- Handle the run event: execute Python or JS in a sandbox in the browser (Pyodide or WebContainers)
- Show output in a terminal panel (xterm.js)
Acceptance: the typed code runs and its output is visible.

## Step 4: Backend and LLM streaming
- Spring Boot: WebSocket endpoint, start-lesson endpoint
- Call an OpenAI-compatible chat-completions API with structured output (JSON) that produces events matching the contract. Empty `LLM_API_KEY` uses the mock provider.
- Parse the stream incrementally and send each completed event to the frontend as soon as it is ready
- In-memory SessionState per session (ConcurrentHashMap)
- API key from environment variable
Acceptance: the user types a topic (for example "binary search") and a live lesson is generated and played.
Tests: unit tests for the incremental parser with a mocked LLM stream.

## Step 5: Microphone and interruption
- STT (Web Speech API first), detect user speech start, trigger interrupt
- Send to backend: user question + snapshot (editor code, board content, last event id)
- Backend cancels the current stream, replans, and streams new events
Acceptance: asking a question mid-lesson gets an answer, then the lesson continues.
Note: cloud agents cannot test audio. Test with mocks; the human tests audio locally.

## Step 6: User edits
- The user can edit the code in the editor
- Edits are included in the snapshot so the model sees them
Acceptance: if I break the code, the tutor notices, explains the mistake, and fixes it.

## Step 7: Persistence in Postgres — done
- Tables for lessons, events, and user progress (Flyway + Spring Data JPA, PostgreSQL)
- Writes are async (@Async / recorder) and never block the live stream
- H2 in PostgreSQL mode for tests
Acceptance: sessions are saved and can be replayed later, with no effect on live latency.

## Step 8: Quality
- Replace browser TTS with a higher-quality streaming TTS service
- Word-level timestamps to sync highlights with spoken words
- System prompt for the "expert teacher" persona: step-by-step explanation, asks questions at the right moments, adapts pace
Acceptance: lessons feel natural and highlights follow the speech.

## Step 9: Lesson on real code
- Allow loading a few chosen files or one folder from a real project (not the whole repo)
- Put the file contents into the model context
- The tutor opens the real code in the editor, highlights it line by line, draws the architecture or data flow on the board, and explains it with voice
- Any change the tutor proposes is shown as a diff and applied only after user approval
Acceptance: I choose one real service from my project, the tutor explains it as a lesson,
then types one small change live in the editor.

## Step 10: UI/UX polish (before deploy) — done

The classroom UI grew feature by feature. Before any deploy, walk the whole product as a student and tighten layout, hierarchy, and feedback. Do not add new teaching capabilities here.

Problems seen so far:
- The editor was too short, then the files column too wide with truncated names, so the code being taught is hard to scan.
- The spoken transcript is a flat log: long lines, little structure, and no sense of which word is live.
- Turn-taking is unclear: tutor typing vs student edit vs ask_user vs mic listening all compete without a single status.
- Mic state is a color change on a small button; Interrupt, Ask, and answering ask_user feel like three different products.
- Whiteboard and terminal share space poorly with the editor; reopening My lessons dumps state with no timeline.

Proposed approach:
- One persistent turn indicator (Tutor speaking / Your turn / Listening / Paused) tied to real state, not ad-hoc button labels.
- A unified input bar: type and mic together, with recording state, interrupt, and ask_user answers in the same control.
- Lesson chrome: readable transcript (current line + history), My lessons reopen/replay with a simple timeline, editor/files as the primary work surface, whiteboard and terminal as supporting panes.
- Keyboard shortcuts (Teach, Interrupt, Mic, Check, Run) and accessibility (focus order, labels, live regions, contrast).
- Responsive: desktop two-column classroom; narrow screens stack without hiding files, board, or terminal.

Scope of the polish: My lessons list and reopen/replay; typed Ask; Mic, interrupt, and ask_user answers; editor and files; whiteboard; terminal. No event-contract changes.

Acceptance:
- A new student can start, interrupt, ask, answer, edit, run, and reopen a lesson without hunting for controls.
- Turn state is visible at a glance; mic recording is obvious; the transcript stays readable while the tutor speaks.
- Files, editor, board, and terminal stay usable together on a laptop and a phone-width viewport.
- Keyboard and screen-reader paths cover Teach, Ask, Mic, Interrupt, Check my code, Run, and Replay.

Done.

## Step 11: Production deployment (tutor.ai-eos.it)

Ship the classroom to Mohsen's Hetzner VPS behind existing `edge-nginx`. Apps live under `/opt/apps/<app>`, run as `deploy`, join external network `edge`. Postgres must not join `edge`. Frontend is a production nginx static build that proxies `/api` and `/ws/lesson` so edge-nginx has one upstream (`ai-tutor-frontend`).

- `docker-compose.prod.yml`: fixed container names, no host ports, `restart: unless-stopped`, memory limits for a 4 GB host, postgres on an internal network + named volume
- `.env.production.example` listing every variable (no real secrets)
- `scripts/deploy.sh`: git pull main, compose up --build, prune dangling images, health check, non-zero on failure
- `.github/workflows/deploy.yml`: after CI on main succeeds (`workflow_run`) plus `workflow_dispatch`; official `ssh` only; secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`
- `docs/DEPLOY.md`: one-time DNS, clone, `.env`, GitHub secrets, first manual deploy, rollback
- Public demo stays in **mock mode** (empty `LLM_API_KEY` / `TTS_API_KEY`) and behind nginx Basic Auth at the edge reverse proxy. Do not put live keys on tutor.ai-eos.it until app auth and rate limiting exist.
- `/ws/lesson` allowed origins come from `WS_ALLOWED_ORIGINS` (localhost in dev, `https://tutor.ai-eos.it` in prod)

Acceptance: draft PR only. Do not merge, do not SSH to the VPS, do not create secrets.

## Definition of done for every step
- Builds pass for frontend and backend
- Tests added and passing
- No secrets in the repo
- PR opened with summary and run/test instructions
