# Celluloid

A quiet, distraction-free personal movie watch and review log sorted by year — self-hosted with a local SQLite database and built for private access over **Tailscale** from both **Web** and **Android**.

## Features

- **Year-First Archive**: Switch between years (`All Years`, `2026`, `2025`, ...) with exact movie counts per year, annual watch goal progress, average rating, total watch time, favorites, rewatches, and an interactive 12-month cadence sparkbar.
- **Poster Grid & Chronological Journal**: Toggle between a 2:3 film poster wall and a month-grouped review diary with half-star ratings (`0.5`–`5.0`), directors, tags, favorites, and rewatch indicators.
- **Automatic Movie Metadata (TMDB + Keyless Fallback)**: Movie search auto-fills posters, release year, director, and runtime out of the box. Set `TMDB_API_KEY` on the server or paste a free TMDB API key / Read Access Token in **Settings** to use full TMDB credits and posters across both Web and Android.
- **At Home & Movie Theater Tracking (with Google Maps)**: Track whether you watched each film at home or in a movie theater. When logging a theater screening, search for the exact cinema via Google Maps Places API (New) (stores only the Google Place ID and fetches live address & "View on Google Maps" links on demand).
- **Letterboxd CSV Import & Portable Export**: Import your existing Letterboxd `diary.csv` or `watched.csv` in a single transaction, or export your entire archive to CSV or JSON anytime.
- **Multi-User Profiles & Strong Authentication**: Each user gets their own private watch archive, annual goal, and profile. Includes salted `scrypt` password login, **TOTP 2FA** (QR code + single-use recovery codes), **Passkeys** (Face ID / Touch ID / Windows Hello), **FIDO2 hardware security keys** (YubiKey / Titan via WebAuthn), active session management, and an **Admin User Management** panel (plus optional self-registration).
- **Private & Self-Hosted**: All accounts and watch logs live in a single SQLite file (`data/celluloid.db`) on your machine.

## Repository Structure

```text
.
├── db.js               # Local SQLite persistence layer (Node.js 22 built-in node:sqlite)
├── auth.js             # Password hashing (scrypt), TOTP 2FA, recovery codes, WebAuthn helpers
├── server.js           # Express server (REST API, auth/WebAuthn, TMDB & Google Places proxy, SPA)
├── src/                # React + TypeScript sleek minimal dark web UI
├── Dockerfile          # Multi-stage Node 22 container image
├── docker-compose.yml  # One-command self-hosting with persistent ./data volume
└── android/            # Native Android app (Kotlin + Jetpack Compose)
```

## Self-Hosting Over Tailscale

### Option 1: Docker Compose (Recommended)

```bash
docker compose up -d --build
```

Your SQLite database is persisted in `./data/celluloid.db`.

- **Bind strictly to Tailscale**: In `docker-compose.yml`, change `"8080:8080"` to `"<your-tailscale-ip>:8080:8080"` so Celluloid is only reachable on your tailnet.
- **Private Tailnet HTTPS (recommended for Passkeys & FIDO2 keys)**: WebAuthn requires HTTPS on a hostname (or `http://localhost`). Expose Celluloid cleanly over HTTPS via Tailscale Serve:

```bash
tailscale serve --bg 8080
```

Then open `https://<your-machine>.<your-tailnet>.ts.net` from any device on your tailnet.

### Option 2: Direct Node.js (v22.5+)

```bash
npm install
npm run build
HOST=0.0.0.0 PORT=8080 npm start
```

Optional environment variables:
- `HOST` — interface to bind (default `0.0.0.0`; set to your Tailscale `100.x.y.z` IP to restrict binding)
- `PORT` — HTTP port (default `8080`)
- `DATA_DIR` / `CELLULOID_DB_PATH` — directory or exact path for `celluloid.db` (default `./data/celluloid.db`)
- `TMDB_API_KEY` — optional TMDB API key or v4 Read Access Token (can also be configured in Settings by an admin)
- `GOOGLE_MAPS_API_KEY` — optional server-side Google Maps API key with **Places API (New)** enabled for movie theater lookup and live theater details (can also be configured in Settings by an admin; never sent to browsers)
- `WEBAUTHN_RP_ID` / `WEBAUTHN_ORIGIN` — optional WebAuthn Relying Party domain & origin overrides (auto-detected from HTTPS `Origin`/`Host` headers when omitted)

## Native Android App

1. Open the `android/` directory in Android Studio (or run `cd android && ./gradlew assembleDebug`).
2. Install on your Android phone connected to Tailscale.
3. Enter your Celluloid Tailscale server URL (e.g. `http://100.x.y.z:8080` or `https://<machine>.<tailnet>.ts.net`) and tap **Connect**.
4. Both your Android app and web browser now read and write the exact same SQLite watch log in real time.
