# Production deploy — tutor.ai-eos.it

This stack runs on Mohsen's Hetzner VPS (~2 vCPU / 4 GB) as user `deploy` (docker group, no sudo, git over SSH). Public HTTP/HTTPS is terminated by `edge-nginx` (compose project in [mohsenhadadi1986/deployment](https://github.com/mohsenhadadi1986/deployment), folder `proxy/`) on the external Docker network `edge`. This app does **not** publish host ports.

## Public demo safety (required)

The LinkedIn / public demo at **tutor.ai-eos.it** must run in **mock mode**:

- Leave `LLM_API_KEY` and `TTS_API_KEY` **empty** in `/opt/apps/ai-tutor/.env`. Empty keys use the deterministic sample lesson and the browser Web Speech API.
- Do **not** put a live OpenAI/OpenRouter key on that host unless both of these exist: nginx Basic Auth (this section) **and** application-level rate limiting. Without those, anyone who reaches `/ws/lesson` can spend the key.
- Sit the site behind nginx Basic Auth in the **deployment** repo, same pattern as `family.ai-eos.it`. Do not edit that repo from this PR; copy the snippet below there yourself.

`WS_ALLOWED_ORIGINS` defaults to `https://tutor.ai-eos.it` in `docker-compose.prod.yml`. The backend rejects `/ws/lesson` handshakes from other `Origin` headers.

| Container | Role | Networks |
| --- | --- | --- |
| `ai-tutor-frontend` | nginx static Angular build; proxies `/api` and `/ws/lesson` | `ai-tutor-internal`, `edge` |
| `ai-tutor-backend` | Spring Boot | `ai-tutor-internal`, `edge` |
| `ai-tutor-postgres` | Postgres 16 | `ai-tutor-internal` only |

edge-nginx needs **one** upstream: `ai-tutor-frontend:80`. WebSocket upgrade for `/ws/lesson` is handled inside the frontend container.

Do not put secrets in git. This document does not create GitHub secrets or change the VPS.

## 1 — DNS

Create an **A** record:

```text
tutor.ai-eos.it  →  <same VPS IPv4 as ai-eos.it>
```

Wait until it resolves before requesting a certificate.

## 2 — Clone on the VPS

As `deploy` (the `edge` network must already exist from the edge-nginx setup):

```bash
docker network inspect edge >/dev/null
git clone git@github.com:mohsenhadadi1986/ai-tutor.git /opt/apps/ai-tutor
cd /opt/apps/ai-tutor
git checkout main
chmod +x scripts/deploy.sh
```

## 3 — Create `.env`

```bash
cd /opt/apps/ai-tutor
cp .env.production.example .env
openssl rand -base64 32
# paste that value into DB_PASSWORD in .env (at least 16 characters; not a placeholder)
```

For the public demo, **leave `LLM_API_KEY` and `TTS_API_KEY` empty** (mock mode). Do not fill them unless nginx Basic Auth **and** rate limiting are in place. `WS_ALLOWED_ORIGINS` must stay `https://tutor.ai-eos.it`. `.env` is gitignored.

## 4 — GitHub Actions secrets

In this repo (**Settings → Secrets and variables → Actions**), add the **same names** as the [deployment](https://github.com/mohsenhadadi1986/deployment) repo:

| Secret | Meaning |
| --- | --- |
| `VPS_HOST` | VPS hostname or IPv4 |
| `VPS_USER` | SSH user (`deploy`) |
| `VPS_SSH_KEY` | Private key for that user (git + docker on the VPS) |
| `VPS_KNOWN_HOSTS` | Output of `ssh-keyscan -H <VPS_HOST>` |

The workflow SSHs and runs `cd /opt/apps/ai-tutor && ./scripts/deploy.sh`. It does not run until CI on `main` has succeeded (or you use **Run workflow**).

## 5 — TLS, Basic Auth, and edge-nginx (deployment repo)

Certificates live in the existing `quickdish_letsencrypt_data` volume. Issue a cert for the new hostname (from the QuickDish certbot profile, same pattern as `family.ai-eos.it`).

Basic Auth files live **outside** git, same host path the edge-nginx container already mounts as `/etc/nginx/htpasswd/` (see [deployment/proxy/README.md](https://github.com/mohsenhadadi1986/deployment/blob/main/proxy/README.md)). `nginx:1.31.4` workers run as uid/gid **101**. Create a tutor htpasswd (do this on the VPS; pick your own username/password):

```bash
sudo apt-get install -y apache2-utils   # provides htpasswd, if missing
sudo mkdir -p /opt/apps/edge-proxy/htpasswd
sudo htpasswd -cB /opt/apps/edge-proxy/htpasswd/tutor YOUR_USERNAME
sudo chown 101:101 /opt/apps/edge-proxy/htpasswd/tutor
sudo chmod 640 /opt/apps/edge-proxy/htpasswd/tutor
```

`-c` creates the file (omit it to add another user). `-B` is bcrypt. The directory is already 755 so uid 101 can traverse it; the file must be 640.

Then add a site file in `/opt/apps/deployment/proxy/conf.d/` (for example `tutor.conf`) that proxies **only** to `ai-tutor-frontend:80`, requires Basic Auth on every location (including `/ws/lesson`), and forwards WebSocket upgrades. Sketch (adjust to match current snippets; this is the `family.ai-eos.it` pattern plus the WebSocket headers this app needs):

```nginx
map $http_upgrade $tutor_connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name tutor.ai-eos.it;
    client_max_body_size 8m;
    include /etc/nginx/snippets/acme-challenge.conf;
    location / {
        return 301 https://tutor.ai-eos.it$request_uri;
    }
}

server {
    listen 443 ssl;
    http2 on;
    server_name tutor.ai-eos.it;

    ssl_certificate     /etc/letsencrypt/live/tutor.ai-eos.it/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tutor.ai-eos.it/privkey.pem;
    include /etc/nginx/snippets/ssl-params.conf;

    client_max_body_size 8m;
    add_header Strict-Transport-Security "max-age=31536000" always;

    set $tutor_upstream ai-tutor-frontend:80;

    location / {
        auth_basic           "AI Tutor demo";
        auth_basic_user_file /etc/nginx/htpasswd/tutor;
        proxy_pass http://$tutor_upstream;
        include /etc/nginx/snippets/proxy-headers.conf;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $tutor_connection_upgrade;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

Browsers reuse the Basic Auth credentials for same-origin WebSocket upgrades, so one `location /` is enough if it also proxies `/ws/lesson`.

Reload after `nginx -t`:

```bash
cd /opt/apps/deployment
git pull --ff-only
docker exec edge-nginx nginx -t && docker exec edge-nginx nginx -s reload
```

That change belongs in the **deployment** repo, not this one. This PR does not edit it.

## 6 — First manual deploy

Before GitHub Actions is used, prove the stack on the VPS:

```bash
cd /opt/apps/ai-tutor
./scripts/deploy.sh
```

The script fast-forwards `main`, runs `docker compose -f docker-compose.prod.yml up -d --build`, waits until the three containers are healthy, checks `/` and `/api/health` through `ai-tutor-frontend`, then prunes dangling images. It exits non-zero on failure.

Confirm:

```bash
docker ps --filter name=ai-tutor-
docker network inspect edge --format '{{range .Containers}}{{.Name}} {{end}}'
# expect ai-tutor-frontend and ai-tutor-backend (not ai-tutor-postgres)
docker exec ai-tutor-frontend wget -qO- http://127.0.0.1/api/health
curl -fsS -o /dev/null -w '%{http_code}\n' https://tutor.ai-eos.it/
```

## 7 — Automatic deploy

After the first manual deploy works, pushes to `main` run **CI** then **Deploy** (`workflow_run` on CI success). `workflow_dispatch` can redeploy without a new push.

## 8 — Rollback

The deploy script does **not** auto-rollback. To restore a previous git revision (named volume `ai-tutor-postgres-data` is left in place):

```bash
cd /opt/apps/ai-tutor
git fetch origin
git log --oneline -10
git reset --hard <previous-good-sha>
docker compose -f docker-compose.prod.yml up -d --build
```

If the new revision already migrated the database, restoring old code may fail until you also restore a matching Postgres dump. Flyway migrations are additive; prefer a forward fix when schema has changed.

```bash
docker exec ai-tutor-postgres pg_dump -U aitutor aitutor > /tmp/aitutor-$(date +%Y%m%d).sql
```
