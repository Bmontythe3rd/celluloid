# Authentication and Security

Celluloid is designed to protect private self-hosted film archives with modern, standards-compliant authentication across both browsers and mobile devices.

---

## Authentication Methods

### 1. Password Authentication (`scrypt`)
- Implemented in `auth.js` using Node.js built-in `crypto.scryptSync`:
  - Parameters: `N = 16384`, `r = 8`, `p = 1`, `keylen = 64` bytes, with a unique 16-byte random salt per user.
  - Verification uses `crypto.timingSafeEqual`.
  - When a login attempt specifies an unknown username, the server still evaluates `scrypt` against a dummy hash (`DUMMY_PASSWORD_HASH`) to mitigate timing-based username enumeration.
- Changing a user's password automatically revokes all of that user's other active sessions.

### 2. TOTP Two-Factor Authentication (RFC 6238)
- Powered by `otpauth` + `qrcode`.
- **Setup Flow**:
  1. `POST /api/auth/totp/setup` generates a 20-byte random secret (`SHA1`, 6 digits, 30-second period) and stores it in `users.totp_pending_secret` (TOTP is **not** active yet).
  2. Returns a `data:image/png;base64,...` QR code (rendered on a clean white card in Web), the manual base32 secret, and the `otpauth://` URI (launchable directly into authenticator apps on Android).
  3. `POST /api/auth/totp/enable` verifies a live 6-digit code (`window: 1` for ±30s clock skew tolerance), activates `totp_enabled = 1`, and generates **8 single-use recovery codes** (`XXXX-XXXX`).
  4. Only **SHA-256 hashes** of the recovery codes are saved in SQLite (`recovery_codes_json`). Plaintext codes are returned once on activation.
- **Disabling TOTP**: Requires confirming with either the user's current password or a live 6-digit TOTP code.

### 3. Passkeys & FIDO2 Hardware Security Keys (WebAuthn)
- Powered by `@simplewebauthn/server` and `@simplewebauthn/browser`.
- Celluloid supports **both** WebAuthn authenticator classes explicitly:
  - **Passkeys (`authenticatorAttachment: "platform"`)**: Face ID, Touch ID, Windows Hello, Android Biometrics, and synced password manager Passkeys (1Password, Bitwarden, iCloud Keychain, Google Password Manager).
  - **FIDO2 Hardware Security Keys (`authenticatorAttachment: "cross-platform"`)**: YubiKey 5 Series, YubiKey Security Key, Google Titan Security Key, SoloKey, and other USB/NFC FIDO2 tokens.
- **Dual Usage**:
  - **Passwordless Sign-In**: Click **Sign in with Passkey or FIDO2 Key** on the login screen (leave username blank for discoverable/resident Passkeys, or enter your username for non-resident hardware keys).
  - **Hardware Second Factor (2FA)**: When signing in with a password on an account that has registered keys, you can complete step 2 with either a TOTP code or by tapping your Passkey / FIDO2 key.
- **User Verification Compatibility**: Registration and authentication request `userVerification: "preferred"` while verifying with `requireUserVerification: false` so both biometric Passkeys and touch-only FIDO2/U2F hardware keys work reliably without lockouts.
- **Origin & RP ID Security**:
  - Automatically derived from HTTPS `Origin` / `X-Forwarded-Host` headers, or pinned via `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN`.
  - Rejects bare IP addresses (`100.x.y.z`) with a clear explanation pointing to `tailscale serve --bg 8080`, because WebAuthn browsers forbid bare IP RP IDs.

---

## Android Browser-Handoff for Passkeys & FIDO2 Keys

Native Android `CredentialManager` WebAuthn requires hosting a signed `/.well-known/assetlinks.json` tied to a fixed release signing key on a public HTTPS domain — which creates friction for self-hosted Tailscale servers and debug APKs.

Celluloid solves this cleanly with a **Browser-Handoff Authorization Flow**:

```mermaid
sequenceDiagram
  participant App as Android App
  participant API as Celluloid Server
  participant Browser as Mobile Browser (Chrome)

  App->>API: POST /api/auth/app-login/start
  API-->>App: { requestId, pollSecret } (stores sha256(pollSecret))
  App->>Browser: Opens https://<host>.ts.net/?appAuth=<requestId>
  Browser->>API: User signs in via Passkey or USB/NFC FIDO2 Key
  Browser->>API: User taps "Approve Android Sign-In" -> POST /api/auth/app-login/approve
  App->>API: Polls POST /api/auth/app-login/exchange { requestId, pollSecret }
  API-->>App: { status: "approved", token, user } (consumes request)
```

Because the phone's system browser executes the WebAuthn ceremony over Tailscale HTTPS, **both Passkeys and USB/NFC YubiKeys work immediately** without any Play Store or `assetlinks.json` setup.

---

## Session & Role Protections

- **Hashed Tokens**: Session tokens are 32 cryptographically random bytes (`base64url`). SQLite stores only `sha256(token)`, so a database leak cannot be replayed directly to hijack sessions.
- **Cookie Flags**: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000` (30 days), and `Secure` automatically enabled whenever `req.secure` or `X-Forwarded-Proto: https` is detected (`app.set('trust proxy', 1)`).
- **Rate Limiting**: Sliding-window per-IP rate limiting protects all auth & 2FA endpoints against brute-force guessing.
- **Admin Safeguards**:
  - Admins cannot delete their own active account.
  - The system blocks disabling, demoting, or deleting the **last active administrator**.
  - Disabling an account immediately deletes all of that user's active sessions.
- **Secret Isolation**: `GOOGLE_MAPS_API_KEY` is write-only via `PUT /api/settings` and is never returned in any API response.
