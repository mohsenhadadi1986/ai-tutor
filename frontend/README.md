# Frontend

Angular 21 classroom UI for AI Tutor: topic composer, live transcript, whiteboard, Monaco editor, xterm terminal, and lesson replay.

The browser talks to the Spring Boot backend over `/api` and `/ws/lesson`. `ng serve` proxies those paths to `http://localhost:8080` (`proxy.conf.json`). The production nginx image in this folder does the same for Docker.

Do not put LLM or TTS keys in frontend code. Keys stay on the backend.

## Commands

npm 11.21.1 is required (npm 10 cannot install this tree):

```bash
corepack npm@11.21.1 ci
corepack npm@11.21.1 start
corepack npm@11.21.1 test
corepack npm@11.21.1 run build
```

Open http://localhost:4200 after `start`. See the root README for Docker and the full product.
