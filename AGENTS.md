# AI Tutor

## Goal
When the user says "teach me X", the tutor explains with voice, writes on a whiteboard, types and runs code live, and can be interrupted with questions.

## Stack
- Frontend: Angular 21 in `/frontend`.
- Backend: Spring Boot 3.5 (Java 21) in `/backend`, with Web, WebSocket, and Validation.
- Database: PostgreSQL for async durable persistence only. Never on the real-time path (audio, events, streaming).
- LLM: OpenAI-compatible chat completions from the backend only (OpenAI or OpenRouter via `LLM_API_KEY` / `LLM_BASE_URL`). Read keys from the environment. Never commit secrets. Empty `LLM_API_KEY` uses the mock lesson.

## Commands
Frontend (npm 11.21.1; npm 10 cannot install this tree):

    cd frontend
    corepack npm@11.21.1 ci
    corepack npm@11.21.1 run build
    corepack npm@11.21.1 test

Backend:

    cd backend
    ./mvnw test
    ./mvnw -DskipTests package

## Run
`docker compose up --build`, then open http://localhost:4200, enter a topic, and press Teach. With no `LLM_API_KEY`, the backend uses a mock lesson.

## Workflow
Read this file and the files for the current PLAN.md step. Do one step at a time. The event contract in PLAN.md stays fixed unless the owner approves a change.
