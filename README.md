<p align="center">
  <img src="public/icon-192.png" alt="Celluloid Logo" width="88" height="88" />
</p>

<h1 align="center">Celluloid</h1>

**A quiet, cinema-first personal movie watch and review archive — sorted by year, self-hosted with SQLite, protected with TOTP 2FA, Passkeys & FIDO2 security keys, and synced in real time across Web and Android over Tailscale.**

---

## Why Celluloid?

Celluloid is built as a private, distraction-free alternative to social movie trackers. There are no algorithms, no ads, no third-party cloud lock-in, and no cluttered feeds — just your posters, ratings, reviews, theater screenings, and yearly watching history stored in a single local SQLite file (`data/celluloid.db`) on hardware you control.

---

## Feature Breakdown

- **Year-First Archive & Insights**
  - Filter instantly across `All Years`, `2027`, `2026`, `2025`, and beyond via an editorial underline Year Rail.
  - View exact film counts per year, personal **Annual Movie Goal** progress bar, average rating, total watch time, theatrical screening count, favorites, rewatches, and an interactive **12-Month Cadence** bar chart (click any month to filter).
- **Poster Wall & Chronological Journal**
  - Toggle between a large **2:3 Poster Grid** (with hover review veil, star rating strip, and venue/favorite/rewatch badges) and a month-grouped **Journal** diary.
  - Rate films in half-star increments (`0.5`–`5.0`), favorite films, mark rewatches, tag entries, and filter/search by title, director, movie theater, tag, or review text.
- **Interactive Calendar Date Picker**
  - Custom obsidian calendar popover on **Web** with clickable **Month** and **Year** dropdowns plus **Today / Yesterday** shortcuts.
  - Native Material 3 **`DatePickerDialog`** on **Android** with built-in year switcher and UTC-safe date selection.
- **At Home & Movie Theater Tracking (with Google Maps)**
  - Log whether each viewing was **At Home** or at a **Movie Theater**, and filter your archive by venue.
  - When **Movie Theater** is selected, search cinemas live via **Google Maps Places API (New)** (`includedPrimaryTypes: ["movie_theater"]`), or enter any theater name manually.
  - Stores only the Google **Place ID** and editable theater label in SQLite; fetches live formatted addresses and **"View on Google Maps"** links on demand.
- **Automatic Movie Metadata (TMDB + Keyless Fallback)**
  - Visual poster-grid movie picker auto-fills high-resolution posters (`w780`), widescreen backdrops (`w1280`), release year, director credits, runtime, and genres via **TMDB**, with a built-in keyless catalog fallback if no TMDB key is configured.
- **Multi-User Profiles, 2FA & Passkey / FIDO2 Authentication**
  - Each user gets a private, isolated watch archive, annual watch goal, display name, and bio.
  - Salted `scrypt` password hashing, **TOTP 2FA** (QR code + manual key + 8 single-use hashed recovery codes), **Passkeys** (Face ID / Touch ID / Windows Hello), **FIDO2 hardware security keys** (YubiKey / Google Titan via WebAuthn), active session revocation, and an **Admin User Management** panel (add/disable/delete users, reset passwords, toggle roles, optional self-registration).
- **Letterboxd CSV Import & Portable Backups**
  - Import existing Letterboxd `diary.csv` or `watched.csv` exports in a single SQLite transaction, or export your archive to **CSV** (including venue, theater, and Place ID) or **JSON** anytime.
- **Native Android Companion App**
  - Built in **Kotlin + Jetpack Compose** with the exact same obsidian monochrome design system, connecting directly to your self-hosted Celluloid server over Tailscale.

---

## System Architecture

```mermaid
flowchart LR
  Web["Web Browser\n(React 19 + TypeScript + Vite)"] -->|HTTPS / Cookie Session| TS["Tailscale Serve\n(Private Tailnet HTTPS)"]
  Android["Android App\n(Kotlin + Jetpack Compose)"] -->|HTTPS / Bearer Token| TS
  TS --> Server["Express Server\n(server.js + auth.js + db.js)"]
  Server --> SQLite[("Local SQLite WAL\n./data/celluloid.db")]
  Server -->|Server-Side Proxy| TMDB["TMDB API v3\n(or iTunes Fallback)"]
  Server -->|Server-Side Proxy| Places["Google Maps\nPlaces API (New)"]
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Web Frontend** | React 19, TypeScript 5.7, Vite 6, `lucide-react`, `@simplewebauthn/browser` |
| **Backend Server** | Node.js 22 (`>=22.5.0`), Express 4, ES Modules |
| **Database** | Node.js 22 built-in `node:sqlite` (`DatabaseSync`, WAL mode, foreign keys) |
| **Auth & Security** | `node:crypto` (`scrypt`, `timingSafeEqual`), `@simplewebauthn/server` (WebAuthn/FIDO2), `otpauth` (RFC 6238 TOTP), `qrcode` |
| **Android App** | Kotlin, Jetpack Compose, Material 3, Coil (`io.coil-kt:coil-compose`), Gradle 8.8, JDK 17 |
| **Container & CI** | Multi-stage `node:22-slim` Docker image, Docker Compose, GitHub Actions Android APK workflow |

---

## Repository Breakdown

```text
celluloid/
├── db.js                     # SQLite schema, non-destructive migrations, per-user CRUD, sessions & keys
├── auth.js                   # scrypt password hashing, TOTP/QR, recovery codes, WebAuthn RP/Origin, rate limiter
├── server.js                 # Express REST API, auth/2FA/WebAuthn routes, TMDB & Google Places proxies, SPA host
├── Dockerfile                # Multi-stage Node 22 container build (build Vite SPA -> slim runtime)
├── docker-compose.yml        # One-command self-hosted deployment with ./data volume persistence
├── src/
│   ├── App.tsx               # Main archive shell, Year Rail, yearly stats, cadence sparkbar, auth gate
│   ├── index.css             # Obsidian monochrome design system tokens & responsive layout styles
│   ├── types.ts              # Shared TypeScript interfaces (MovieLog, AuthUser, PasskeyInfo, TheaterDetails)
│   ├── services/
│   │   ├── authService.ts    # Login, setup, TOTP, WebAuthn Passkey/FIDO2, profile & admin API client
│   │   └── movieService.ts   # Watch logs, settings, TMDB catalog & Google Places theater API client
│   ├── utils/format.ts       # Date/runtime formatting, sanitization, Letterboxd CSV import/export
│   └── components/
│       ├── AuthScreen.tsx    # Initial owner setup, sign-in, 2FA TOTP/FIDO2 & passwordless Passkey login
│       ├── AccountModal.tsx  # Profile, TOTP 2FA enrollment, Passkey/FIDO2 keys, Sessions & Admin Users
│       ├── LogMovieModal.tsx # Visual TMDB poster picker, venue & Google Maps theater search, rating/review
│       ├── DatePickerField.tsx # Interactive obsidian calendar popover with Month/Year selectors
│       ├── FilmDetailModal.tsx # Full-bleed TMDB backdrop hero, watch stamp, live Google Maps theater strip
│       ├── PosterCard.tsx    # 2:3 film poster tile with hover review veil & venue/favorite/rewatch badges
│       ├── SettingsModal.tsx # Annual watch goal, admin TMDB & Google Maps keys, CSV/JSON import & export
│       └── StarRating.tsx    # Half-star display & interactive 0.5–5.0 selector
├── android/                  # Native Kotlin + Jetpack Compose Android companion app
│   ├── app/src/main/java/com/celluloid/app/
│   │   ├── MainActivity.kt
│   │   ├── model/MovieModels.kt
│   │   ├── data/CelluloidRepository.kt
│   │   └── ui/
│   │       ├── theme/Theme.kt
│   │       ├── CelluloidViewModel.kt
│   │       ├── CelluloidApp.kt
│   │       └── AuthAndAccountComponents.kt
│   └── gradlew               # Gradle 8.8 wrapper
├── wiki/                     # Full technical documentation (mirrored to the GitHub Wiki tab)
└── .github/workflows/
    ├── android-apk.yml       # Automated debug APK CI build
    └── sync-wiki.yml         # Publishes wiki/*.md to the GitHub Wiki tab
```

---

## Installation & Self-Hosting Guide

### Prerequisites

- **Docker + Docker Compose** (recommended), or **Node.js 22.5+** for bare-metal installs
- **Tailscale** (recommended) for private VPN access and automatic HTTPS certificates

---

### Option 1: Docker Compose (Recommended)

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Bmontythe3rd/celluloid.git
   cd celluloid
   ```

2. **Optional — Bind strictly to your Tailscale IP** in `docker-compose.yml`:
   ```yaml
   ports:
     - "<your-tailscale-ip>:8080:8080"
   ```
   *(Leave as `"8080:8080"` if you plan to front it with `tailscale serve` or access it on your local LAN.)*

3. **Build and start the container**:
   ```bash
   docker compose up -d --build
   ```
   *(On Linux hosts where your user isn't in the `docker` group, prefix with `sudo`.)*

4. **Enable Private Tailnet HTTPS (Required for Passkeys & FIDO2 Hardware Keys)**:
   ```bash
   tailscale serve --bg 8080
   ```
   Celluloid is now reachable privately across your tailnet at:
   ```text
   https://<your-machine>.<your-tailnet>.ts.net
   ```

5. **Updating later** (your SQLite archive in `./data/celluloid.db` is preserved and migrated automatically):
   ```bash
   git pull
   docker compose up -d --build
   ```

---

### Option 2: Direct Node.js (v22.5+)

```bash
git clone https://github.com/Bmontythe3rd/celluloid.git
cd celluloid
npm install
npm run build
HOST=0.0.0.0 PORT=8080 npm start
```

---

### First-Time Setup Checklist

1. **Create Your Owner Admin Account**: Open Celluloid in your browser. On a fresh database (or right after upgrading from a pre-auth database), you'll see **Create Owner Account**. Creating this profile grants Administrator privileges and automatically transfers any previously logged movies to your profile.
2. **Enable TOTP 2FA, Passkeys & FIDO2 Keys**: Click your profile pill in the top right → **2FA & Passkeys**:
   - Click **Set Up TOTP 2FA** to scan the QR code and store your 8 single-use recovery codes.
   - Click **Add Passkey** (Face ID / Touch ID / Windows Hello) and/or **Add FIDO2 Security Key** (YubiKey / Google Titan). *(Requires HTTPS via `tailscale serve` or `http://localhost`.)*
3. **Configure TMDB & Google Maps Integrations (Optional)**: Click the gear icon (**Settings**):
   - Paste a free **TMDB API Key or Read Access Token** for full posters, widescreen backdrops, directors, and runtimes.
   - Paste a server-side **Google Maps API Key** (with **Places API (New)** enabled and IP-restricted to your server's public IP) for live movie theater lookup and on-demand cinema addresses & Maps links.
4. **Add Other Users (Optional)**: Click the **Users** icon in the top bar (Admin only) to create separate profiles for family or friends, or enable **Self-Registration** for your tailnet.

---

### Installing the Android Companion App

1. **Download the pre-built APK**: Open the latest passing **Build Android APK** run in the **Actions** tab and download the `celluloid-debug-apk` artifact (`app-debug.apk`), or build it yourself:
   ```bash
   cd android
   ./gradlew assembleDebug
   ```
2. **Install on your Android device** (enable *Install unknown apps* when prompted) while connected to Tailscale.
3. **Connect & Sign In**: Enter your Tailscale URL (e.g. `https://<your-machine>.<your-tailnet>.ts.net`), tap **Connect**, and sign in with your username/password (+ TOTP 2FA) or tap **Passkey / FIDO2 Key (Browser)** for hardware key / Passkey sign-in.

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Network interface to bind |
| `PORT` | `8080` | HTTP listening port |
| `DATA_DIR` | `./data` | Directory where `celluloid.db` is stored |
| `CELLULOID_DB_PATH` | `<DATA_DIR>/celluloid.db` | Exact SQLite database file path override |
| `TMDB_API_KEY` | *(empty)* | Optional server-wide TMDB v3 API key or v4 Read Access Token (also configurable in Admin Settings) |
| `GOOGLE_MAPS_API_KEY` | *(empty)* | Optional server-wide Google Maps **Places API (New)** key (never sent to browsers; also configurable in Admin Settings) |
| `WEBAUTHN_RP_ID` | *(auto)* | Optional WebAuthn Relying Party domain override (auto-detected from HTTPS `Origin`/`Host`) |
| `WEBAUTHN_ORIGIN` | *(auto)* | Optional WebAuthn origin override (e.g. `https://celluloid.your-tailnet.ts.net`) |
| `WEBAUTHN_RP_NAME` | `Celluloid` | Display name shown in Passkey / FIDO2 prompts |

---

## Full Documentation (Wiki)

Every part of Celluloid is documented in depth in the **[Celluloid Wiki](https://github.com/Bmontythe3rd/celluloid/wiki)** (source tracked in [`wiki/`](wiki/Home.md)):

- **[Home](https://github.com/Bmontythe3rd/celluloid/wiki)** — Documentation overview & quick navigation
- **[Architecture Overview](https://github.com/Bmontythe3rd/celluloid/wiki/Architecture-Overview)** — End-to-end system design, data flows, and multi-client architecture
- **[Design System](https://github.com/Bmontythe3rd/celluloid/wiki/Design-System)** — Criterion/MUBI obsidian aesthetic, typography, color tokens, and UI patterns across Web & Android
- **[Backend and Database](https://github.com/Bmontythe3rd/celluloid/wiki/Backend-and-Database)** — SQLite WAL schema, all tables, indexes, non-destructive migrations, and sanitization rules
- **[API Reference](https://github.com/Bmontythe3rd/celluloid/wiki/API-Reference)** — Complete REST API specification for Auth, 2FA, WebAuthn, Admin Users, Movie Logs, Settings, TMDB & Google Places
- **[Authentication and Security](https://github.com/Bmontythe3rd/celluloid/wiki/Authentication-and-Security)** — `scrypt` hashing, TOTP 2FA & recovery codes, WebAuthn Passkeys & FIDO2 keys, session security, and Android browser-handoff login
- **[Deployment and Tailscale](https://github.com/Bmontythe3rd/celluloid/wiki/Deployment-and-Tailscale)** — Docker Compose, Tailscale Serve HTTPS, reverse proxies, backups, and upgrades
- **[Android Companion App](https://github.com/Bmontythe3rd/celluloid/wiki/Android-Companion-App)** — Kotlin/Compose architecture, state management, Material 3 components, Passkey handoff, and APK builds
- **[Integrations and Data](https://github.com/Bmontythe3rd/celluloid/wiki/Integrations-and-Data)** — TMDB metadata enrichment, Google Maps Places API (New) compliance, and Letterboxd CSV import/export
