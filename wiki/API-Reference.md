# API Reference

All endpoints accept and return JSON (`Content-Type: application/json`).

- **Authentication**: Protected endpoints accept either an `HttpOnly` session cookie (`celluloid_session`) or an `Authorization: Bearer <token>` header. Missing or expired credentials return HTTP `401`.
- **Admin Endpoints**: Require `role === "admin"`, returning HTTP `403` for non-admin members.
- **Rate Limiting**: Login, setup, registration, TOTP verification, and WebAuthn verification routes enforce a sliding-window limit of **25 requests per 15 minutes per IP per route** (HTTP `429`).

---

## Health & Auth Status

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ status: "ok", app: "celluloid", storage: "sqlite", multiUser: true, needsSetup }` |
| `GET` | `/api/auth/status` | Public | Returns `{ needsSetup, orphanLogCount, allowSelfRegistration, authenticated, user }` |

---

## Onboarding, Login & 2FA

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/setup` | Public (first run only) | Creates the initial `admin` owner account `{ username, displayName, password }`, claims orphan `movie_logs`, and returns `{ user, token, claimedLogs }` |
| `POST` | `/api/auth/register` | Public (if enabled) | Creates a `member` account `{ username, displayName, password }` when `allowSelfRegistration` is enabled |
| `POST` | `/api/auth/login` | Public | Verifies `{ username, password }`. If 2FA/keys are configured, returns `{ requires2fa: true, challengeId, methods: { totp, webauthn }, user }`; otherwise sets cookie and returns `{ requires2fa: false, user, token }` |
| `POST` | `/api/auth/login/totp` | Public (with `challengeId`) | Completes password login with `{ challengeId, code }` (accepts 6-digit TOTP or single-use recovery code). Returns `{ user, token, usedRecoveryCode }` |
| `POST` | `/api/auth/webauthn/2fa/options` | Public (with `challengeId`) | Generates WebAuthn assertion options for second-factor FIDO2/Passkey verification |
| `POST` | `/api/auth/webauthn/2fa/verify` | Public (with `challengeId`) | Verifies `{ challengeId, webauthnChallengeId, response }` and issues a full session `{ user, token }` |
| `POST` | `/api/auth/webauthn/login/options` | Public | Generates passwordless Passkey / FIDO2 login options (accepts optional `{ username }` for non-discoverable hardware keys) |
| `POST` | `/api/auth/webauthn/login/verify` | Public | Verifies `{ challengeId, response }`, updates signature counter, and issues session `{ user, token }` |
| `POST` | `/api/auth/logout` | Optional | Deletes current session from SQLite and clears `celluloid_session` cookie |

---

## Android Browser-Handoff Passkey / FIDO2 Login

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/app-login/start` | Public | Creates a 10-minute handoff request; returns `{ requestId, pollSecret, expiresAt }` |
| `POST` | `/api/auth/app-login/approve` | Required | Called from the Web UI after signing in with Passkey/FIDO2; marks `{ requestId }` approved for `req.user.id` |
| `POST` | `/api/auth/app-login/exchange` | Public (with `pollSecret`) | Polled by Android with `{ requestId, pollSecret }`. Returns `{ status: "pending" }` or `{ status: "approved", token, user }` (single-use) |

---

## Account, Profile, TOTP, Passkeys & Sessions

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/me` | Required | Returns `{ user, passkeys, sessions }` for the signed-in user |
| `PUT` | `/api/auth/profile` | Required | Updates `{ displayName, bio, annualGoal }` |
| `POST` | `/api/auth/password` | Required | Verifies `{ currentPassword }`, updates to `{ newPassword }`, and revokes all other active sessions |
| `DELETE` | `/api/auth/sessions/:id` | Required | Revokes a specific active session belonging to the user |
| `POST` | `/api/auth/totp/setup` | Required | Generates a pending TOTP secret; returns `{ qrDataUrl, manualSecret, otpauthUri }` |
| `POST` | `/api/auth/totp/enable` | Required | Verifies `{ code }` against pending secret, activates TOTP, and returns `{ user, recoveryCodes }` (8 single-use codes shown once) |
| `POST` | `/api/auth/totp/disable` | Required | Disables TOTP after verifying `{ password }` or `{ code }` |
| `POST` | `/api/auth/webauthn/register/options` | Required | Generates WebAuthn registration options for `{ keyType: "passkey" \| "security_key" }` |
| `POST` | `/api/auth/webauthn/register/verify` | Required | Verifies registration `{ challengeId, keyType, name, response }` and stores public key |
| `PATCH` | `/api/auth/webauthn/keys/:id` | Required | Renames a registered Passkey or FIDO2 key (`{ name }`) |
| `DELETE` | `/api/auth/webauthn/keys/:id` | Required | Removes a registered Passkey or FIDO2 key |

---

## Admin User Management

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/admin/users` | Admin | Lists all users with film counts, TOTP status, key counts, and `allowSelfRegistration` |
| `POST` | `/api/admin/users` | Admin | Creates a user `{ username, displayName, password, role }` (`"admin"` or `"member"`) |
| `PATCH` | `/api/admin/users/:id` | Admin | Updates `{ displayName, role, disabled, newPassword }` (guards against disabling/demoting last active admin; disabling revokes sessions) |
| `DELETE` | `/api/admin/users/:id` | Admin | Deletes a user, their sessions, keys, and `movie_logs` (cannot delete self or last active admin) |

---

## Watch Logs (Scoped to Authenticated User)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/logs` | Required | Lists the user's logs ordered by `watched_date DESC`. Optional `?year=YYYY` query filter |
| `POST` | `/api/logs` | Required | Creates a watch log (`title`, `watchedDate`, `rating`, `review`, `director`, `releaseYear`, `runtimeMinutes`, `posterUrl`, `backdropUrl`, `genres`, `tags`, `tmdbId`, `venue`, `theaterName`, `theaterPlaceId`, `rewatch`, `liked`) |
| `POST` | `/api/logs/import` | Required | Bulk-imports `{ logs: MovieLogDraft[] }` inside a single SQLite transaction |
| `PUT` | `/api/logs/:id` | Required | Updates an existing watch log owned by the user |
| `DELETE` | `/api/logs/:id` | Required | Deletes a watch log owned by the user |

---

## Settings & External Metadata Proxies

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/settings` | Required | Returns user's `annualGoal`, integration booleans (`hasTmdbConfigured`, `hasGoogleMapsKey`, `allowSelfRegistration`), and for admins only `tmdbApiKey` (never returns raw `googleMapsApiKey`) |
| `PUT` | `/api/settings` | Required | Updates user's `annualGoal`; admins may also update `tmdbApiKey`, `googleMapsApiKey`, `clearGoogleMapsApiKey`, and `allowSelfRegistration` |
| `GET` | `/api/movies/search?q=<query>` | Required | Searches TMDB v3 (if configured) or falls back to keyless iTunes Movie Search |
| `GET` | `/api/movies/tmdb/:id` | Required | Fetches full TMDB movie details including director credits, runtime, genres, `w780` poster, and `w1280` backdrop |
| `POST` | `/api/theaters/autocomplete` | Required | Server-side proxy to Google Maps Places API (New) `places:autocomplete` restricted to `includedPrimaryTypes: ["movie_theater"]`. Accepts `{ input, sessionToken }` |
| `GET` | `/api/theaters/:placeId` | Required | Server-side proxy to Google Maps Places API (New) `places/{placeId}` returning live `{ placeId, name, formattedAddress, mapsUrl }`. Optional `?sessionToken=` |
