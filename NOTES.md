# NOTES

Working notes for development sessions: decisions, to-dos, data formats, and API references. Not public-facing.

---

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-12-01 | Static site on GitHub Pages at `stmorse.github.io/shatranj/` | Simple and free. No custom domain for now (can be added later without code changes). |
| 2026-12-01 | License: GPL-3.0 | Stockfish and chessground are GPL-3. The repo is public and non-commercial. |
| 2026-12-01 | Stack: Vite + plain TypeScript, no UI framework | Keep it light. Revisit if state management gets painful. |
| 2026-12-01 | Rules: chess.js. Board: chessground. | Mature libraries; chessground has the best mobile drag/tap support. |
| 2026-12-01 | Opening book is self-built from the Lichess game DB, not from the Lichess API | No API dependency or rate limits; works offline; we control the size. |
| 2026-12-01 | Python tooling uses `uv` | User preference. |
| 2026-12-01 | Persistence: localStorage (settings, progress), IndexedDB for game history, JSON export/import | No accounts. Export protects against cleared browser data. |
| 2026-12-01 | Routing: hash routes (`#/openings`, `#/tactics`, `#/play`) | GitHub Pages has no server-side SPA fallback. |
| 2026-12-01 | PWA: deferred | Possible future effort (vite-plugin-pwa). Static data makes it cheap to add later. |

## Style guide

- Dark neutral palette with one accent color. Minimal text; no decorative flourishes.
- The board is the main element: about 90% of viewport width on mobile, with a side panel on desktop.
- Nav: top bar on desktop, bottom tab bar on mobile. Three items: Openings / Tactics / Play.
- Pieces: Lichess cburnett set (CC BY-SA). Credit it if shipped.

---

## Roadmap / to-do

### Phase 0: Scaffold
- [ ] Vite + TS project, `base: '/shatranj/'`
- [ ] GitHub Actions workflow that deploys to Pages
- [ ] Hash router and app shell (nav, dark theme, responsive layout)
- [ ] Board component wrapping chessground + chess.js (legal moves, promotion, flip, last-move highlight)
- [ ] Storage module: versioned localStorage wrapper, export/import JSON
- [ ] `scripts/` Python project (`uv init`), with data outputs written to `public/data/`

### Phase 1: Openings
**1a. Explorer**
- [ ] `scripts/`: download `lichess-org/chess-openings` TSVs and build a FEN → name/ECO lookup
- [ ] `scripts/`: stream one Lichess monthly PGN dump; filter by rating (≥2000 avg?) and standard time controls; count positions to N plies
- [ ] Prune rare positions (min game count) and shard output JSON by position hash. Target a few MB total.
- [ ] Explorer UI: board, move list with frequency and W/D/L bar, opening name, back/forward, move-path breadcrumb

**1b. Trainer**
- [ ] Repertoire builder: choose a side, add lines from the explorer
- [ ] Drill mode: the app plays opponent replies weighted by popularity; the user must find their repertoire move
- [ ] Spaced repetition (SM-2 or FSRS-lite) per position/line, stored in localStorage

### Phase 2: Tactics
**2a. Puzzles**
- [ ] `scripts/`: download the Lichess puzzle CSV; choose a subset (~20–50k) balanced across themes and ratings
- [ ] Shard by rating band (and/or theme) into small JSON files plus an index
- [ ] Puzzle UI: auto-play the setup move, accept the user's solution moves, auto-reply opponent moves, show success/fail
- [ ] Filters: theme(s), rating range, phase (middlegame etc.)

**2b. Progress and assistance**
- [ ] User puzzle rating (Glicko-2), per-theme accuracy, history
- [ ] Hints: highlight the piece to move first, then the target square
- [ ] Later: engine-backed "why" (needs Phase 3 engine)

### Phase 3: Play
**3a. Basic play**
- [ ] Stockfish WASM (single-threaded, lite network) in a Web Worker, lazy-loaded only on Play
- [ ] UCI wrapper: `position`, `go movetime/depth`, parse `bestmove` / `info`
- [ ] Play UI: choose a color, clock optional, resign/undo, PGN export

**3b. Characters and history**
- [ ] Strength below ~1300: MultiPV + weighted random selection among top moves
- [ ] Characters: bias move choice (aggressive → checks/captures; solid → trades/safety, etc.)
- [ ] Game history in IndexedDB, with review using engine eval
- [ ] Stretch: Maia (human-like nets) via onnxruntime-web. Check its license and model sizes first.

### Future / maybe
- [ ] PWA (installable, offline)
- [ ] Custom domain

---

## Data sources and formats

### lichess-org/chess-openings (CC0)
- Repo: https://github.com/lichess-org/chess-openings
- Files `a.tsv` … `e.tsv`, columns `eco`, `name`, `pgn`. About 3.5k named lines.
- Use: map final position (EPD/FEN without move counters) → name. Names only; no statistics.

### Lichess game database (CC0)
- https://database.lichess.org/ : monthly `.pgn.zst` dumps, each tens of GB compressed
- Plan: stream-decompress (`zstandard`), parse headers first and skip games by rating/time control before parsing moves
- Python libs (via uv): `python-chess`, `zstandard`
- Output (draft): `public/data/book/<shard>.json`, keyed by normalized FEN → `{ moves: [{ san, uci, n, w, d, b }] }`

### Lichess puzzle database (CC0)
- https://database.lichess.org/#puzzles : `lichess_db_puzzle.csv.zst`
- Columns: `PuzzleId, FEN, Moves, Rating, RatingDeviation, Popularity, NbPlays, Themes, GameUrl, OpeningTags`
- **Gotcha:** `FEN` is the position *before* the opponent's move. `Moves[0]` is the opponent's setup move, played automatically. The user solves from `Moves[1]`, alternating with opponent replies.
- Moves are in UCI notation, space-separated. Themes are space-separated tags (e.g. `fork pin middlegame mateIn2 short`).
- Filter by `Popularity` and `NbPlays` for quality.

---

## Engine notes (Stockfish WASM)

- GitHub Pages cannot set COOP/COEP headers, so there's no `SharedArrayBuffer` and no multi-threaded builds. Use a **single-threaded** build. (Fallback if threads are ever needed: coi-serviceworker.)
- Prefer the **lite** NNUE network (a few MB) over the full network (tens of MB) for mobile.
- Run in a Web Worker and talk to it over the UCI text protocol.
- Useful UCI options: `Skill Level` (0–20), `UCI_LimitStrength` + `UCI_Elo` (floor ≈ 1300+), `MultiPV`
- Candidate packages: `stockfish` (npm, nmrugg/stockfish.js) or lichess `stockfish.wasm`. **TBD:** confirm current build options and file sizes when we start Phase 3.

## Storage schema (draft)

All keys are prefixed `shatranj:` and carry a schema version for migrations.

| Key | Contents |
|---|---|
| `shatranj:settings` | theme, board orientation prefs, piece set, sound |
| `shatranj:openings` | repertoire lines, SRS state per position |
| `shatranj:tactics` | user rating (Glicko-2), per-theme stats, recent puzzle IDs |
| IndexedDB `games` | full game records (PGN, date, opponent character, result) |

## Open questions
- Lichess explorer API: does it now require auth? (Not needed since we're self-building, but useful to know for "live" fallback.)
- Book parameters: rating floor, ply depth, min-count threshold, which month(s). Tune for size.
- Maia: license and browser feasibility.
