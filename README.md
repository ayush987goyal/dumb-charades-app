# Dumb Charades

A fast, mobile-first party game and movie generator for playing Dumb Charades with friends and family. Built with Next.js, Tailwind CSS, and TypeScript.

**Live app:** [https://playdumbcharades.vercel.app](https://playdumbcharades.vercel.app)

## What is inside

- **1,120 curated movies across 4 categories:**
  - **Bollywood (491 titles):** Hand-picked Hindi films from the 1950s through 2026, including the latest box-office hits, selected specifically for charades actability. Every movie either breaks down into concrete physical words or has a famous cultural signature pose. See [docs/bollywood-charades-movies-research.md](docs/bollywood-charades-movies-research.md) for the full catalog and acting cues.
  - **Hollywood (439 titles):** Animation, franchises, comedies, classics and recent hits that Indian groups know, picked so each title can be acted word by word. See [docs/research/hollywood-library.md](docs/research/hollywood-library.md).
  - **South Indian (120 titles):** Telugu, Tamil, Malayalam and Kannada films that Hindi-speaking groups know, mostly pan-India releases. Titles use the name Hindi audiences saw, with the original in brackets when it differs, e.g. "Makkhi (Eega)". See [docs/research/south-indian-library.md](docs/research/south-indian-library.md).
  - **World Cinema (70 titles):** Korean hits, Studio Ghibli and anime, and the best-known British, European, Chinese and other world films. See [docs/research/library-quality-and-categories.md](docs/research/library-quality-and-categories.md).
- **Automatic word count badge:** Each movie card displays the word count (`1 Word`, `4 Words`) right above the title, splitting on spaces and hyphens so the actor immediately knows how many fingers to hold up.
- **Team and individual modes:** Alternate automatically between Team A and Team B with live team scoreboards, or play free-for-all individual rounds with accuracy tracking.
- **Configurable round timer with audio and haptic cues:** Choose 1, 2, 3, or 5-minute turns. Plays a warning sound and pulses a 10-second haptic heartbeat countdown before the final buzzer.
- **Cross-platform web haptics and screen wake lock:** Uses the Web Vibration API (`navigator.vibrate`) on Android and a hidden `<input type="checkbox" switch>` toggle to fire the hardware Taptic Engine on iOS 17.4+ and iOS 18+ Safari. Keeps the phone screen awake during active rounds via the Screen Wake Lock API (`navigator.wakeLock`).
- **No-repeat movie history:** Completed movies are stored in `localStorage` so cards never repeat across turns or sessions until you clear the history.
- **Installable PWA:** Ships with a web app manifest and home-screen icons for standalone fullscreen play on iOS and Android.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000` in your browser.

## Project structure

- `app/page.tsx`: Main game state machine (`setup -> playerEntry -> playing -> results`).
- `app/layout.tsx`: Root layout, SEO metadata, OpenGraph tags, and `WebApplication` JSON-LD schema.
- `app/manifest.json`: PWA manifest with standard and maskable icons.
- `components/game-setup.tsx`: Mode, round duration, and multi-category selection screen.
- `components/player-name-input.tsx`: Turn handoff screen before starting the countdown.
- `components/game-play.tsx`: Active round timer, word count badge, movie display, wake lock, and Got It / Skip controls.
- `components/game-results.tsx`: Round summary, player accuracy, and Team A vs. Team B leaderboard.
- `data/movies/`: JSON movie catalogs (`bollywood.json`, `hollywood.json`, `south-indian.json`, `world-cinema.json`) and `rejected.json` blocklist.
- `lib/movies/index.ts`: Category exports, deduplicated pool selection, and dynamic catalog counts.
- `lib/haptics.ts`: Dual-engine web haptics (`navigator.vibrate` + iOS Safari switch Taptic Engine) and Screen Wake Lock helper.
- `lib/storage.ts`: `localStorage` persistence for completed movie history.
- `scripts/`: Title validator (`validate-titles.mjs`), automated release updater (`update-movies.mjs`), and issue-to-PR helper (`apply-movie-issue.mjs`).
- `docs/bollywood-charades-movies-research.md`: Research criteria, primary sources, and acting cues for the Bollywood movie catalog.

## Updating the movie catalog

Movie lists live as plain JSON arrays in `data/movies/`. After editing any file, run:

```bash
pnpm run validate:titles
```

### Automated monthly PR workflow

`.github/workflows/update-movies.yml` runs on the 1st of every month (or anytime via **Actions → Auto-update movie catalog → Run workflow**):

1. Discovers recent releases from **Wikipedia** box-office tables (works with zero API keys) and optionally **TMDb** across all 4 categories when `TMDB_READ_ACCESS_TOKEN` or `TMDB_API_KEY` is added to repository secrets.
2. Deduplicates candidates against `data/movies/*.json` and `data/movies/rejected.json`.
3. Curates for urban Indian recognisability, actability, and ASCII formatting using **Gemini** when `GEMINI_API_KEY` is set (automatically trying `gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite` → `gemini-2.5-flash` with retry on transient errors), falling back cleanly to heuristic mode if unavailable.
4. Runs `validate-titles.mjs` and opens a review PR (`chore/auto-update-movies`) with a per-category summary table.

To test locally without modifying files:

```bash
pnpm run movies:dry-run
```

### Issue-to-PR suggestions and removals

Use the **Suggest or report a movie** issue form (`.github/ISSUE_TEMPLATE/movie-update.yml`). When a maintainer adds the `approved` label, `.github/workflows/apply-movie-issue.yml` automatically applies the addition or removal (adding removed titles to `data/movies/rejected.json` so they are never re-suggested), validates the catalog, and opens a PR that closes the issue.
