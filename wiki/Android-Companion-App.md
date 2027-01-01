# Android Companion App

The native Android companion app (`android/`) is written in **Kotlin** with **Jetpack Compose** and **Material 3**, delivering full visual and functional parity with the Web app while connecting directly to your self-hosted Celluloid server over Tailscale.

---

## Technical Specifications

- **Language & UI**: Kotlin, Jetpack Compose (Compose BOM `2024.12.01`), Material 3, `material-icons-extended`
- **Image Loading**: Coil (`io.coil-kt:coil-compose:2.7.0`) for TMDB posters and backdrops
- **Concurrency**: Kotlin Coroutines (`kotlinx-coroutines-android:1.9.0`) + `StateFlow`
- **SDK Targets**: `compileSdk = 35`, `targetSdk = 35`, `minSdk = 26` (Android 8.0+)
- **Build Toolchain**: Gradle `8.8` wrapper, JDK `17`
- **Networking**: `HttpURLConnection` (`Dispatchers.IO`) with `Authorization: Bearer <token>` and automatic `401` session expiration handling

---

## Package Structure

```text
android/app/src/main/java/com/celluloid/app/
├── MainActivity.kt                  # Edge-to-edge ComponentActivity hosting CelluloidTheme + CelluloidApp
├── model/
│   └── MovieModels.kt               # MovieLog, MovieLogDraft, AuthUser, AuthStatus, PasskeyInfo,
│                                    # Pending2fa, TheaterSuggestion, TheaterDetails, Formatters
├── data/
│   └── CelluloidRepository.kt       # CelluloidApiClient: all REST endpoints, JSON parsing, Bearer auth, 401 handling
└── ui/
    ├── theme/Theme.kt               # Pure obsidian monochrome Material 3 darkColorScheme & Typography
    ├── CelluloidViewModel.kt        # AndroidViewModel + CelluloidUiState StateFlow, SharedPreferences persistence,
    │                                # debounced TMDB & Google Places search, browser-handoff login polling
    ├── CelluloidApp.kt              # Archive grid/journal, Year Rail, cadence bars, LogFilmSheet (with M3 DatePicker),
    │                                # FilmDetailSheet (live Google Maps theater details), SettingsSheet
    └── AuthAndAccountComponents.kt  # AuthFlowCard (setup, login, TOTP 2FA, browser Passkey/FIDO2 handoff)
                                     # and AccountSheet (Profile, TOTP 2FA, Passkey list, Admin User Management)
```

---

## Key Features & UX Details

### 1. Server Connection & Authentication Flow
1. Enter your Tailscale server URL (e.g., `https://<machine>.<tailnet>.ts.net` or `http://100.x.y.z:8080`) and tap **Connect**.
2. The app calls `/api/health` and `/api/auth/status`:
   - If `needsSetup` is true → renders **Create Owner Account**.
   - If an existing Bearer token in `SharedPreferences` is valid → loads your archive immediately.
   - Otherwise → renders **Sign In** (Password + TOTP 2FA / Recovery Code, optional Self-Registration, and **Passkey / FIDO2 Key (Browser)** handoff).
3. If a session is revoked remotely, any HTTP `401` response throws `UnauthorizedException`, clears the saved token, and returns gracefully to the Sign In screen.

### 2. Visual Archive & Logging
- **Atmospheric TMDB Backdrop**: Top header softly renders your active year's featured film backdrop fading into `#080809`.
- **Year Rail & Monthly Cadence**: Scrollable underline year tabs, unboxed metrics (`AVG`, `TIME`, `THEATER`, `FAVS`, `REWATCH`), annual goal progress bar, and tappable 12-month bars.
- **Visual 3-Column Poster Search**: Typing a film title displays a 3-column TMDB poster grid; tapping a film enriches full director/runtime/backdrop details.
- **Material 3 Calendar Date Picker**: Tapping the **Watched Date** card opens `DatePickerDialog` (using UTC midnight conversions via `ZoneOffset.UTC` to avoid off-by-one timezone shifts) alongside quick **Today** / **Yesterday** chips.
- **Movie Theater & Google Maps**: Selecting **Movie Theater** reveals a Google Maps Places autocomplete picker with session tokens; opening a theater-logged film fetches live cinema address + a **View on Google Maps** button (`LocalUriHandler`).

### 3. Account, 2FA & Admin Sheet
Tap the profile icon in the top bar to open `AccountSheet`:
- **Profile**: Edit display name, bio, annual goal, change password, or sign out.
- **2FA & Keys**: Enable TOTP 2FA (with a 1-tap **Open in Authenticator App** `otpauth://` button, copyable secret, and copyable recovery codes), disable TOTP, view/revoke Passkeys & FIDO2 keys, or open the server in your browser to enroll a new Passkey/FIDO2 key.
- **Users (Admin)**: Toggle self-registration, create users, change roles, disable/enable accounts, or delete users.

---

## Building & Installing the APK

### Option 1: Automated GitHub Actions Build (Recommended)
Every push modifying `android/**` triggers `.github/workflows/android-apk.yml`, which builds `app-debug.apk` on `ubuntu-latest` (JDK 17) and uploads it as the **`celluloid-debug-apk`** artifact (retained 30 days).

1. Go to **GitHub → Actions → Build Android APK**.
2. Open the latest passing run and download **`celluloid-debug-apk`**.
3. Unzip and install `app-debug.apk` on your Android phone.

### Option 2: Build Locally with Gradle / Android Studio
```bash
cd android
./gradlew assembleDebug
```
The compiled APK is output to:
```text
android/app/build/outputs/apk/debug/app-debug.apk
```
You can also open the `android/` directory directly in **Android Studio** to run on a physical device or emulator.
