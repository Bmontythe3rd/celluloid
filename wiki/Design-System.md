# Design System

Celluloid's visual language is inspired by **Criterion Channel** and **MUBI** — a serene, editorial **pure obsidian monochrome** interface where film artwork and typography take center stage and chrome fades into the dark.

---

## Aesthetic Philosophy

1. **Film Artwork First**: No heavy boxes, noisy badges, or neon gradients competing with posters. High-resolution `w780` 2:3 film posters and `w1280` atmospheric backdrops provide the color.
2. **Pure Obsidian Monochrome**: Deep `#080809` canvas, layered `#0F0F12` / `#16161A` surfaces, hairline `8%` white dividers, pure white `#FFFFFF` active accents, and silver `#9C9CA6` metadata.
3. **Single Semantic Accent**: Cinema Crimson (`#E55353`) is reserved strictly for **Favorites** (heart icon) and destructive/error actions (Delete, Disable, alerts).
4. **Editorial Typography Pairing**: Expressive display serif headlines paired with clean geometric sans body copy and tabular monospace figures for dates, years, ratings, and counts.

---

## Color Tokens

Both Web (`src/index.css`) and Android (`android/app/src/main/java/com/celluloid/app/ui/theme/Theme.kt`) share the exact same color palette:

| Token | Web CSS Variable | Android Constant | Hex / Value | Usage |
| --- | --- | --- | --- | --- |
| **Canvas** | `--bg` | `ObsidianBg` | `#080809` | Primary page & scaffold background |
| **Elevated Surface** | `--bg-elevated` | `ElevatedSurface` | `#0F0F12` | Modals, bottom sheets, auth cards |
| **Card Surface** | `--bg-surface` | `CardSurface` | `#16161A` | Poster placeholders, theater cards, inputs |
| **Hairline Border** | `--border` | `HairlineBorder` | `rgba(255, 255, 255, 0.08)` (`0x14FFFFFF`) | Subtle horizontal rules & card outlines |
| **Primary Text** | `--text` | `WarmIvory` | `#F5F5F7` | Headings, film titles, active tabs |
| **Secondary Text** | `--text-secondary` | `SecondaryText` | `#9C9CA6` | Directors, dates, helper text |
| **Muted Text** | `--text-muted` | `MutedText` | `#5C5C66` | Inactive years, placeholders, labels |
| **Primary Accent** | `--accent` | `CelluloidAmber` | `#FFFFFF` | Primary buttons, active pills, selected calendar day |
| **Accent Ink** | `--accent-ink` | `ObsidianBg` | `#080809` | Text/icons rendered on `#FFFFFF` surfaces |
| **Crimson Accent** | `--crimson` | `CinemaCrimson` | `#E55353` | Favorite hearts, destructive actions, error alerts |

---

## Typography Scale

| Role | Web Font (`index.html`) | Android Font | Usage |
| --- | --- | --- | --- |
| **Display / Editorial Serif** | `Instrument Serif`, Georgia | `FontFamily.Serif` | Brand wordmark, active year headline (`68px` Web / `54sp` Android), film detail titles, modal headers |
| **UI Body Sans** | `Inter`, system-ui | `FontFamily.SansSerif` | Reviews, form controls, navigation, metadata |
| **Tabular Monospace** | `JetBrains Mono` | `FontFamily.Monospace` | Watch years, ISO dates, ratings (`4.5`), runtimes (`2h 18m`), film counts, TOTP/recovery codes |

---

## Key UI Surfaces & Patterns

### 1. Atmospheric Cinema Backdrop
The archive header pulls the widescreen TMDB backdrop (`w1280`) from the most recently favorited (or most recently logged) film in the active year and dissolves it smoothly into `#080809` through a dark vertical gradient scrim.

### 2. Underline Year Rail & Unboxed Yearly Summary
- **Year Rail**: Minimalist horizontal tabs (`All Years`, `2027`, `2026`, ...) with film counts and a crisp `2px` white bottom underline on the selected year.
- **Unboxed Metrics**: Large serif year headline alongside an unboxed horizontal metric strip (**Avg Rating**, **Watch Time**, **In Theaters**, **Favorites**, **Rewatches**), an optional **Annual Goal** progress bar, and an interactive **12-Month Cadence** bar chart where clicking/tapping any month filters the list below.

### 3. Poster Grid & Chronological Journal
- **Poster Grid (`PosterCard.tsx` / `PosterGridCard`)**: 2:3 film posters with subtle hairline inner borders, a bottom resting bar (half-stars + venue/rewatch/favorite icons), and on Web a hover reveal veil displaying a review excerpt and theater name. Films without artwork render an editorial typographic poster card.
- **Journal View**: Month-grouped chronological review diary showing watched date, thumbnail poster, title, release year, director, movie theater name, rating, venue/flag icons, review excerpt, and `#tags`.

### 4. Visual Movie Picker & Interactive Calendar
- **Log Film Flow**: Opens directly onto a large search bar with a visual **3-column poster grid** (on both Web and Android) so picking a film feels like browsing a cinema catalog.
- **Calendar Date Picker**:
  - **Web (`DatePickerField.tsx`)**: Clicking anywhere on the Watched Date field opens a floating obsidian calendar popover with clickable **Month** and **Year** dropdowns, arrow navigation, circular white active-day selection, and **Today** / **Yesterday** shortcuts.
  - **Android (`LogFilmSheet`)**: Tapping the Watched Date card opens Material 3's native `DatePickerDialog` styled with obsidian surfaces and pure white active selection.

### 5. Film Detail Hero & Live Theater Strip
- Edge-to-edge TMDB backdrop header with floating archive-year pill, overlapping 2:3 poster, watch stamp bar (`Watched Date`, `Movie Theater` / `At Home`, rating, favorite, rewatch), an on-demand **Google Maps Theater Strip** (live cinema address + **View on Google Maps** link), and generous editorial line-height (`1.65`) for reading reviews.
