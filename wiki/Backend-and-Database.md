# Backend and Database

Celluloid's backend runs on **Node.js 22** (`>=22.5.0`) using **Express 4** and Node's built-in **`node:sqlite`** (`DatabaseSync`) driver — requiring zero external database servers and zero native C++ build toolchains.

---

## SQLite Configuration

On startup (`db.js`):
- Resolves `DB_PATH` from `CELLULOID_DB_PATH` or `${DATA_DIR}/celluloid.db` (default `./data/celluloid.db`).
- Creates parent directories automatically (`fs.mkdirSync(..., { recursive: true })`).
- Enables:
  - `PRAGMA journal_mode = WAL;` (concurrent reads during writes, crash safety)
  - `PRAGMA foreign_keys = ON;` (enforces cascading deletes on `sessions` and `passkeys`)

---

## Entity-Relationship Overview

```mermaid
erDiagram
  users ||--o{ movie_logs : owns
  users ||--o{ sessions : has
  users ||--o{ passkeys : registers

  users {
    TEXT id PK
    TEXT username UK
    TEXT display_name
    TEXT bio
    TEXT role
    INTEGER annual_goal
    TEXT password_hash
    TEXT totp_secret
    INTEGER totp_enabled
    TEXT totp_pending_secret
    TEXT recovery_codes_json
    INTEGER disabled
    TEXT created_at
    TEXT updated_at
  }

  movie_logs {
    TEXT id PK
    TEXT user_id
    TEXT title
    INTEGER release_year
    TEXT watched_date
    INTEGER watched_year
    REAL rating
    TEXT review
    TEXT director
    TEXT poster_url
    TEXT backdrop_url
    INTEGER runtime_minutes
    TEXT genres_json
    TEXT tags_json
    INTEGER tmdb_id
    TEXT venue
    TEXT theater_name
    TEXT theater_place_id
    INTEGER rewatch
    INTEGER liked
    TEXT created_at
    TEXT updated_at
  }

  sessions {
    TEXT id PK
    TEXT token_hash UK
    TEXT user_id FK
    TEXT user_agent
    TEXT ip_address
    TEXT created_at
    TEXT last_seen_at
    TEXT expires_at
  }

  passkeys {
    TEXT id PK
    TEXT user_id FK
    TEXT name
    TEXT key_type
    TEXT public_key
    INTEGER counter
    TEXT device_type
    INTEGER backed_up
    TEXT transports_json
    TEXT aaguid
    TEXT created_at
    TEXT last_used_at
  }
```

---

## Complete Table Breakdown

### 1. `users`
Stores user profiles, roles, per-user annual movie goals, password hashes, and TOTP 2FA state.
- `role`: `'admin'` or `'member'`
- `password_hash`: `scrypt$<16-byte-salt-hex>$<64-byte-derived-hex>`
- `totp_secret` / `totp_pending_secret`: Base32 RFC 6238 secret (pending until verified by a live 6-digit code)
- `recovery_codes_json`: JSON array of **SHA-256 hashes** of single-use recovery codes (plaintext is never stored)
- `disabled`: `1` prevents sign-in and immediately revokes active sessions

### 2. `movie_logs`
Stores each user's film diary entries.
- Indexed on `(user_id, watched_year DESC, watched_date DESC)`, `(watched_year DESC, watched_date DESC)`, and `(watched_date DESC)`.
- `rating`: `0.0` (unrated) to `5.0` snapped strictly to `0.5` increments.
- `venue`: `''`, `'home'`, or `'theater'`.
- `theater_name`: Editable cinema display label (cleared when `venue !== 'theater'`).
- `theater_place_id`: Google Place ID matching `/^[A-Za-z0-9_-]{1,256}$/`. Only the Place ID is persisted; formatted addresses and Google Maps URIs are fetched live on demand.

### 3. `sessions`
Tracks active authenticated browser and Android sessions.
- Stores `token_hash` (SHA-256 of the opaque 32-byte random token) — never the raw bearer/cookie secret.
- Foreign key `user_id REFERENCES users(id) ON DELETE CASCADE`.
- 30-day rolling expiration (`expires_at`), updating `last_seen_at` on each authenticated request.

### 4. `passkeys`
Stores WebAuthn credentials for both platform **Passkeys** and cross-platform **FIDO2 hardware security keys**.
- `id`: Base64URL WebAuthn credential ID.
- `key_type`: `'passkey'` (platform authenticator) or `'security_key'` (cross-platform USB/NFC FIDO2 key).
- `public_key`: Base64URL-encoded COSE public key bytes.
- `counter`: Signature counter updated on every assertion to detect cloned authenticators.
- `transports_json`: JSON array of authenticator transports (`usb`, `nfc`, `ble`, `internal`, `hybrid`).

### 5. `auth_challenges`
Short-lived (5-minute), single-use challenges for multi-step login and WebAuthn ceremonies (`login_2fa`, `webauthn_reg`, `webauthn_auth`, `webauthn_2fa`). Expired rows are pruned automatically on insert.

### 6. `app_login_requests`
Short-lived (10-minute) browser-handoff records enabling the Android app to delegate Passkey & USB/NFC FIDO2 sign-in to the device's system browser. Stores `poll_secret_hash` (SHA-256) so only the originating Android client can exchange an approved request for a Bearer token.

### 7. `settings`
Server-wide key-value store for shared integrations and registration policy:
- `tmdbApiKey`: Shared TMDB API key / Read Access Token (admin-editable)
- `googleMapsApiKey`: Server-side Google Maps Places API (New) key (admin write-only; never exposed via `GET /api/settings`)
- `allowSelfRegistration`: `'true'` or `'false'` (default `'false'`)

---

## Non-Destructive Schema Migrations

`db.js` inspects `PRAGMA table_info(movie_logs)` on every boot and applies safe `ALTER TABLE` statements for any missing columns (`user_id`, `venue`, `theater_name`, `theater_place_id`).

When upgrading from an earlier single-user Celluloid database:
1. Existing `movie_logs` rows receive `user_id = ''`.
2. `GET /api/auth/status` detects `users` count = `0` and reports `needsSetup: true` with `orphanLogCount`.
3. When the owner completes **Create Owner Account** (`POST /api/auth/setup`), `createUser(..., { claimOrphanLogs: true })` atomically assigns all orphan logs (`UPDATE movie_logs SET user_id = ? WHERE user_id = ''`) and copies the legacy `annualGoal` into the owner's profile.

---

## Input Sanitization & Validation

All payloads are validated server-side before hitting SQLite:
- **Usernames**: Lowercase, 3–32 chars matching `/^[a-z0-9][a-z0-9._-]{2,31}$/`.
- **Passwords**: 8–128 characters.
- **Dates**: Validated against `YYYY-MM-DD` within `1900`–`2100`; `watchedYear` is derived server-side from `watchedDate`.
- **URLs**: Poster & backdrop URLs must start with `http://` or `https://` (max 1000 chars).
- **Google Place IDs**: Strictly validated against `/^[A-Za-z0-9_-]{1,256}$/` to prevent path traversal in proxy requests.
- **Arrays**: Genres (max 10, 40 chars each) and lowercase deduplicated Tags (max 15, 40 chars each).
