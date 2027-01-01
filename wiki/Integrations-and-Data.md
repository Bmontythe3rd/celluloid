# Integrations and Data

Celluloid integrates with **TMDB** for film metadata, **Google Maps Places API (New)** for movie theater lookup, and **Letterboxd CSV** for painless archive migration and backups.

---

## 1. TMDB Movie Metadata (with Keyless Fallback)

- **Without a TMDB Key**: `GET /api/movies/search` automatically falls back to Apple's keyless iTunes Movie Search endpoint so film logging works out of the box with posters, release years, directors, and runtimes.
- **With a TMDB Key** (recommended):
  - Get a free API Key or v4 Read Access Token from [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api).
  - Configure it server-wide via `TMDB_API_KEY` in `docker-compose.yml` or in **Settings → TMDB API Key** (Admin only).
  - Celluloid auto-detects v3 API keys vs v4 Bearer Read Access Tokens.
  - Selecting a movie calls `GET /api/movies/tmdb/:id` (`append_to_response=credits`) to enrich:
    - High-resolution **`w780`** poster
    - Widescreen **`w1280`** backdrop (used in the archive atmospheric header and full-bleed film detail hero)
    - Director credits, runtime (minutes), genres, and release year
  - If TMDB is temporarily unreachable, `server.js` falls back gracefully to the keyless catalog and surfaces a non-blocking warning.

---

## 2. Google Maps Places API (New) — Movie Theater Lookup

When a viewing's venue is set to **Movie Theater**, users can search real cinemas via Google Maps or type any cinema name manually.

### Architecture & Terms of Service Compliance
Celluloid's Google Maps integration is strictly engineered for **Google Maps Platform Terms of Service** compliance:
- **Server-Side Proxy Only**: All Places API (New) calls run through `server.js` using `GOOGLE_MAPS_API_KEY` (stored write-only in SQLite or environment variables — never sent to browsers or Android).
- **Place ID Storage Only**: SQLite stores only the Google **Place ID** (`theater_place_id`) and the user's editable label (`theater_name`). Formatted addresses, coordinates, and Google Maps URIs are **never cached** in SQLite.
- **On-Demand Live Details**: Opening a theater-logged film fetches live details via `GET /api/theaters/:placeId`, returning:
  - `displayName`
  - `formattedAddress`
  - `googleMapsLinks.placeUri` (**View on Google Maps** link)
- **Autocomplete Session Tokens & Minimal Field Masks**:
  - Web and Android generate a UUID session token across `/api/theaters/autocomplete` (`includedPrimaryTypes: ["movie_theater"]`) and `/api/theaters/:placeId?sessionToken=...`, resetting the token upon selection.
  - Minimal `X-Goog-FieldMask` headers keep requests fast and avoid unnecessary SKU billing tiers:
    - Autocomplete: `suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text`
    - Place Details: `id,displayName,formattedAddress,googleMapsLinks.placeUri`

### Configuring Your Google Maps API Key
1. Ensure **Places API (New)** (`places.googleapis.com`) is enabled on your Google Cloud project.
2. Restrict the server API key by:
   - **IP address**: your self-hosted server's public egress IP (`curl -s https://api64.ipify.org`)
   - **API target**: `Places API (New)` (`places.googleapis.com`)
3. Paste the key into **Settings → Google Maps API Key — Theater Search** (Admin only) or set `GOOGLE_MAPS_API_KEY` in `docker-compose.yml`.

---

## 3. Letterboxd CSV Import & Portable Archive Export

### Importing from Letterboxd
1. Export your Letterboxd data from Letterboxd Settings → Import & Export → **Export Your Data**.
2. In Celluloid, open **Settings → Import from Letterboxd** and upload `diary.csv` (recommended — preserves watched dates, ratings, rewatches, tags) or `watched.csv`.
3. Celluloid parses the CSV client-side (`src/utils/format.ts` → `parseLetterboxdCsv`) and bulk-inserts all entries in a single atomic SQLite transaction (`POST /api/logs/import`), automatically sorting each film into its watched year.
4. Also recognizes optional Celluloid columns (`Venue`, `Theater`, `Theater Place ID`, `Director`, `Liked`, `Review`) so Celluloid's own CSV exports round-trip losslessly.

### Exporting Your Archive
From **Settings → Export Your Archive**, each user can download their entire personal log at any time:
- **CSV** (`celluloid-archive-YYYY-MM-DD.csv`): Columns `Watched Date`, `Watched Year`, `Title`, `Release Year`, `Director`, `Venue`, `Theater`, `Theater Place ID`, `Rating`, `Liked`, `Rewatch`, `Runtime (min)`, `Genres`, `Tags`, `Review`.
- **JSON** (`celluloid-archive-YYYY-MM-DD.json`): Full structured array of `MovieLog` objects.
