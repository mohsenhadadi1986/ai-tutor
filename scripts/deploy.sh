#!/usr/bin/env bash
# Run on the VPS as user `deploy` from /opt/apps/ai-tutor (or via GitHub Actions SSH).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

COMPOSE=(docker compose -f docker-compose.prod.yml)
CONTAINERS=(ai-tutor-postgres ai-tutor-backend ai-tutor-frontend)

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

[ -d .git ] || fail "$ROOT is not a git checkout"
[ -f docker-compose.prod.yml ] || fail "docker-compose.prod.yml missing"
[ -f .env ] || fail ".env is missing. Copy .env.production.example to .env and set secrets."

password="$(grep -E '^DB_PASSWORD=' .env | tail -n1 | cut -d= -f2- | tr -d '"' || true)"
[ -n "${password}" ] || fail "DB_PASSWORD is not set in .env"
[ "${#password}" -ge 16 ] || fail "DB_PASSWORD must be at least 16 characters"
case "${password}" in
  *placeholder*|*replace-with*|aitutor|changeme|password)
    fail "DB_PASSWORD is still a placeholder"
    ;;
esac
unset password

env_value() {
  grep -E "^$1=" .env | tail -n1 | cut -d= -f2- | tr -d '"' || true
}

llm_key="$(env_value LLM_API_KEY)"
tts_key="$(env_value TTS_API_KEY)"
if [ -n "${llm_key}" ] || [ -n "${tts_key}" ]; then
  echo "WARNING: LLM_API_KEY and/or TTS_API_KEY is set."
  echo "The public demo at tutor.ai-eos.it must stay keyless (mock mode) unless nginx Basic Auth AND rate limiting are in place."
fi
unset llm_key tts_key

if [ -n "$(git status --porcelain)" ]; then
  echo "ERROR: working tree is not clean; refusing to deploy" >&2
  git status
  exit 1
fi

export GIT_TERMINAL_PROMPT=0
git fetch origin
git checkout main
echo "Commits to apply:"
git log --oneline --no-decorate HEAD..origin/main || true
git pull --ff-only origin main

echo "Building and starting containers..."
"${COMPOSE[@]}" up -d --build

wait_healthy() {
  local name=$1
  local i status
  for i in $(seq 1 90); do
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$name" 2>/dev/null || echo missing)"
    if [ "$status" = "healthy" ]; then
      echo "$name is healthy"
      return 0
    fi
    if [ "$status" = "unhealthy" ]; then
      echo "ERROR: $name is unhealthy" >&2
      docker logs --tail 80 "$name" || true
      return 1
    fi
    echo "waiting for $name ($status) [$i/90]"
    sleep 2
  done
  echo "ERROR: $name did not become healthy in time" >&2
  docker logs --tail 80 "$name" || true
  return 1
}

for name in "${CONTAINERS[@]}"; do
  wait_healthy "$name"
done

echo "Checking HTTP through ai-tutor-frontend..."
docker exec ai-tutor-frontend wget -q -O /dev/null http://127.0.0.1/ \
  || fail "frontend did not serve /"
docker exec ai-tutor-frontend wget -q -O - http://127.0.0.1/api/health \
  | grep -q ok \
  || fail "/api/health did not return ok"

echo "Pruning dangling images..."
docker image prune -f

echo "Deploy OK: $(git rev-parse --short HEAD)"
"${COMPOSE[@]}" ps
