# Deployment and Tailscale

Celluloid is built to run privately on a home server, NAS, Raspberry Pi, or VPS inside your **Tailscale** tailnet with zero public internet exposure.

---

## Docker Compose Deployment (Recommended)

### 1. Clone and Build

```bash
git clone https://github.com/Bmontythe3rd/celluloid.git
cd celluloid
# If running from the feature branch before PR #1 is merged:
git checkout feat/celluloid-web-and-android

docker compose up -d --build
```

*(If your Linux user is not in the `docker` group, run `sudo docker compose up -d --build` or add your user via `sudo usermod -aG docker $USER` and log out/in.)*

### 2. Inspect Logs & Health

```bash
docker compose logs -f celluloid
curl -s http://localhost:8080/api/health
```

Expected response:
```json
{"status":"ok","app":"celluloid","storage":"sqlite","multiUser":true,"needsSetup":true}
```

### 3. Restrict Binding to Tailscale Only

By default `docker-compose.yml` exposes `"8080:8080"`. To ensure Celluloid is unreachable on your LAN and only listens on your Tailscale interface (or loopback for `tailscale serve`), edit `docker-compose.yml`:

```yaml
ports:
  # Option A: Loopback only (ideal when using `tailscale serve --bg 8080`)
  - "127.0.0.1:8080:8080"
  # Option B: Direct Tailscale IP
  # - "100.x.y.z:8080:8080"
```

---

## Enabling Private HTTPS with Tailscale Serve (Required for Passkeys & FIDO2)

WebAuthn (Passkeys, Touch ID, Face ID, YubiKeys, Titan Security Keys) requires a **secure context (HTTPS)** on a **hostname** (browsers block WebAuthn on bare IP addresses like `http://100.x.y.z:8080`).

Tailscale gives every machine on your tailnet a private, auto-renewing Let's Encrypt TLS certificate (`*.ts.net`):

1. Enable **MagicDNS** and **HTTPS Certificates** in your [Tailscale Admin Console → DNS](https://login.tailscale.com/admin/dns).
2. On your Celluloid host, run:
   ```bash
   tailscale serve --bg 8080
   ```
3. Verify the serve status:
   ```bash
   tailscale serve status
   ```
4. Open `https://<your-machine>.<your-tailnet>.ts.net` in your browser and connect your Android app to that same HTTPS URL.

Celluloid sets `app.set('trust proxy', 1)`, so it automatically detects `X-Forwarded-Proto: https` and `X-Forwarded-Host`, marks session cookies as `Secure`, and auto-configures the WebAuthn Relying Party ID (`<your-machine>.<your-tailnet>.ts.net`).

---

## Using Another Reverse Proxy (Caddy / Nginx / Traefik)

If you use a custom domain behind Caddy, Nginx, or Traefik, forward `Host`, `X-Forwarded-Proto`, and `X-Forwarded-For`, and optionally pin WebAuthn environment variables in `docker-compose.yml`:

```yaml
environment:
  - WEBAUTHN_RP_ID=celluloid.yourdomain.com
  - WEBAUTHN_ORIGIN=https://celluloid.yourdomain.com
  - WEBAUTHN_RP_NAME=Celluloid
```

---

## Upgrading Without Data Loss

All state lives in the mounted `./data` volume (`./data/celluloid.db`). Upgrading is safe and non-destructive:

```bash
cd celluloid
git pull
docker compose up -d --build
```

On startup, `db.js` checks existing SQLite columns and applies any new migrations automatically.

---

## Backups & Portability

### Hot SQLite Backup (Safe While Running)
Because Celluloid uses SQLite WAL mode (`celluloid.db`, `celluloid.db-wal`, `celluloid.db-shm`), use SQLite's online backup command (or stop the container first) so the snapshot is consistent:

```bash
sqlite3 ./data/celluloid.db ".backup './celluloid-backup-$(date +%F).db'"
```

Or stop briefly and copy the `./data` folder:

```bash
docker compose stop
cp -a ./data "./celluloid-data-backup-$(date +%F)"
docker compose start
```

### Portable User Exports
Each user can also export their personal archive anytime from **Settings → Export Your Archive** as **CSV** (compatible with spreadsheets and Letterboxd re-import) or **JSON**.
