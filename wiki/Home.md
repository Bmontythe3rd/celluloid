# Celluloid Wiki

Welcome to the technical documentation for **Celluloid** — a self-hosted, multi-user personal movie watch & review archive built for private access over **Tailscale** from both **Web** and **Android**.

## Documentation Index

| Page | What It Covers |
| --- | --- |
| **[Architecture Overview](Architecture-Overview.md)** | System topology, multi-client request flows, server-side API proxy design, and data isolation |
| **[Design System](Design-System.md)** | Pure obsidian monochrome palette, typography scale, Web & Android visual parity, and component anatomy |
| **[Backend and Database](Backend-and-Database.md)** | Node.js 22 `node:sqlite` WAL schema, tables, indexes, non-destructive migrations, and input sanitization |
| **[API Reference](API-Reference.md)** | Complete HTTP REST endpoints for Auth, 2FA, WebAuthn, Admin Users, Movie Logs, Settings, TMDB & Google Places |
| **[Authentication and Security](Authentication-and-Security.md)** | `scrypt` password hashing, TOTP 2FA & recovery codes, Passkeys & FIDO2 hardware keys, sessions, and threat model |
| **[Deployment and Tailscale](Deployment-and-Tailscale.md)** | Docker Compose, Tailscale Serve HTTPS, reverse proxies, database backups, and zero-downtime upgrades |
| **[Android Companion App](Android-Companion-App.md)** | Kotlin + Jetpack Compose architecture, ViewModel state machine, Material 3 UI, Passkey handoff, and CI APK builds |
| **[Integrations and Data](Integrations-and-Data.md)** | TMDB metadata + keyless fallback, Google Maps Places API (New) compliance, and Letterboxd CSV import/export |

## Quick Links

- **Repository**: [github.com/Bmontythe3rd/celluloid](https://github.com/Bmontythe3rd/celluloid)
- **Quick Start**: See [Deployment and Tailscale](Deployment-and-Tailscale.md) or the root `README.md`
- **Database File**: Persisted locally at `./data/celluloid.db` (SQLite WAL mode)
