# Celluloid

A quiet, distraction-free personal movie watch and review log sorted by year — built for both **Web** and **Android**, sharing a single cloud-synced personal archive.

## Features

- **Year-First Archive**: Switch between years (`All Years`, `2026`, `2025`, ...) with exact movie counts per year, annual watch goal progress, average rating, total watch time, favorites, rewatches, and an interactive 12-month cadence bar.
- **Poster Grid & Chronological Journal**: Toggle between a crisp 2:3 film poster wall and a monthly diary ledger with reviews, directors, tags, and half-star ratings (`0.5`–`5.0`).
- **Automatic Movie Metadata (TMDB + Zero-Setup Search)**: Auto-fills posters, release year, director, runtime, and genres out of the box, and supports plugging in your personal TMDB API key or Read Access Token in Settings (synced privately across Web and Android).
- **Letterboxd Import & Portable Export**: Import your existing Letterboxd `diary.csv` or `watched.csv` directly into Celluloid, or export your archive anytime to CSV or JSON.
- **Web + Native Android**: Shared Google Sign-In and cloud database (`celluloid-db`) with owner-only security rules.

## Repository Structure

```text
.
├── src/                        # React + TypeScript web app
├── server.js                   # Express server (SPA + TMDB / catalog search proxy)
├── firestore.rules             # Owner-scoped Firestore security rules
├── firebase-blueprint.json     # Shared data model blueprint
├── firebase-applet-config.json # Web SDK config + named database ID
└── android/                    # Native Android app (Kotlin + Jetpack Compose)
```

## Local Development

### Web App

```bash
bun install
bun run build
npm start
```

Open `http://localhost:8080`.

### Android App

Open the `android/` directory in Android Studio, or build from the command line:

```bash
cd android
./gradlew assembleDebug
```

> **Note for Android Google Sign-In**: Register your local debug/release SHA-1 fingerprint on the Android app (`com.celluloid.app`) in Firebase Console when testing Google Sign-In on a physical device or emulator.
