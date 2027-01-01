# Architecture Overview

Celluloid follows a **single-container, local-first client–server architecture**. One lightweight Node.js 22 container serves the compiled React SPA, all REST APIs, authentication/WebAuthn verification, external metadata proxies (TMDB + Google Maps Places API New), and a local SQLite database.

---

## High-Level Topology

```mermaid
flowchart TB
  subgraph Clients
    Web["Web Browser\nReact 19 + Vite SPA\n(HttpOnly Cookie Session)"]
    Android["Android App\nKotlin + Jetpack Compose\n(Bearer Token Session)"]
  end

  subgraph PrivateNetwork["Private Network (Tailscale)"]
    Serve["Tailscale Serve\nTLS Termination (HTTPS)\n*.ts.net"]
  end

  subgraph Container["Celluloid Docker Container (Node.js 22)"]
    Express["server.js\nExpress 4 REST API + Static SPA"]
    Auth["auth.js\nscrypt · TOTP · WebAuthn · Rate Limiter"]
    DB["db.js\nnode:sqlite DatabaseSync (WAL)"]
  end

  subgraph Storage
    SQLite[("./data/celluloid.db\nSQLite WAL Volume")]
  end

  subgraph Upstream["External APIs (Server-Proxied)"]
    TMDB["TMDB v3 API\n(or iTunes Search Fallback)"]
    Places["Google Maps\nPlaces API (New)"]
  end

  Web --> Serve
  Android --> Serve
  Serve --> Express
  Express --> Auth
  Express --> DB
  DB --> SQLite
  Express --> TMDB
  Express --> Places
```

---

## Core Architectural Principles

1. **Zero Cloud Lock-In**: Every user profile, watch entry, rating, review, session, and WebAuthn public key lives inside a single file (`data/celluloid.db`). Backing up your entire server is copying one file.
2. **Strict Multi-User Isolation**: All movie log queries (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) filter by the authenticated session's `user_id`. Users can never read or modify another user's archive.
3. **Server-Side Secret Proxying**:
   - External API keys (`TMDB_API_KEY`, `GOOGLE_MAPS_API_KEY`) never leave the server for non-admin clients, and `GOOGLE_MAPS_API_KEY` is **never** returned to any browser or mobile client—even admins only overwrite or clear it.
   - All Google Places API (New) calls execute server-side in `server.js` using minimal `X-Goog-FieldMask` headers and session tokens.
4. **Dual Session Transport**:
   - **Web** clients authenticate via an `HttpOnly`, `SameSite=Lax` (`Secure` on HTTPS) cookie (`celluloid_session`).
   - **Android** clients authenticate via `Authorization: Bearer <token>` stored in app-private `SharedPreferences`.
   - Both transports use the exact same `sessions` table storing only the **SHA-256 hash** of the opaque 32-byte random token.
5. **Single Source of Truth Across Platforms**:
   - Both the Web SPA (`src/`) and the native Android app (`android/`) speak the exact same REST API contract, share the exact same SQLite database in real time, and mirror the same visual design system.

---

## Request Lifecycle

```mermaid
sequenceDiagram
  participant C as Client (Web / Android)
  participant S as server.js (Express)
  participant A as auth.js
  participant D as db.js (SQLite)

  C->>S: HTTP Request (Cookie or Bearer Token)
  S->>A: extractSessionToken(req) + sha256Hex(token)
  S->>D: getSessionWithUser(tokenHash)
  alt Valid & not expired & user active
    D-->>S: { session, user } (updates last_seen_at)
    S->>D: Execute user-scoped query (WHERE user_id = req.user.id)
    D-->>S: Result rows
    S-->>C: 200 JSON Response
  else Missing / expired / revoked
    S-->>C: 401 { error: "Authentication required" }
  end
```

---

## Key Modules

| File | Responsibility |
| --- | --- |
| `server.js` | Express app configuration (`trust proxy`), auth middleware (`attachAuth`, `requireAuth`, `requireAdmin`), all REST endpoints, WebAuthn verification, TMDB/iTunes & Google Places proxies, and SPA fallback routing |
| `auth.js` | Password hashing (`scrypt`), timing-safe verification, opaque token generation, SHA-256 hashing, single-use recovery codes, RFC 6238 TOTP generation + QR PNG creation, dynamic WebAuthn RP ID/Origin resolution, cookie helpers, and sliding-window rate limiting |
| `db.js` | SQLite connection setup (WAL mode, foreign keys), table DDL, non-destructive `ALTER TABLE` startup migrations, prepared statements, input sanitization, and atomic transactions |
| `src/` | React 19 + TypeScript single-page application bundled by Vite 6 into `dist/` |
| `android/` | Native Android application written in Kotlin + Jetpack Compose targeting SDK 35 (`minSdk 26`) |
