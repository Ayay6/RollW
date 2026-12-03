# RollW

A tiny Overwatch hero randomizer that floats on your desktop.
**Phase 1:** the compact desktop widget.

## Use

| Action | Does |
| --- | --- |
| Click a slot | Toggle that role on/off |
| Click the emblem | Roll heroes for every active, unlocked slot |
| Drag the emblem | Move the widget |
| Right-click a portrait | Reroll just that hero |
| Double-click a portrait | Lock / unlock that hero |
| Chevron beside the emblem | Expand the panel (pin on top, data source, quit) |

No hero is ever picked twice in one team. Slot choices, locks and the last team
are saved in `localStorage`. The window position is saved by `tauri-plugin-window-state`.

## Run

```bash
npm install
npm run dev        # browser preview at http://localhost:1420 (fake desktop backdrop)
npm test           # randomizer tests
npm run tauri dev  # the real transparent, frameless, always-on-top window
npm run tauri build
```

`tauri dev` / `tauri build` need **Rust** (https://rustup.rs) and, on Windows,
**Visual Studio Build Tools with "Desktop development with C++"**. WebView2 ships with Windows 11.

## Development environment (the "venv" question)

There is no Python here, so there is no `venv` to create. Each toolchain keeps itself isolated in its own way:

| Toolchain | Where it lives | Python equivalent |
| --- | --- | --- |
| **Node packages** (React, Vite, Tauri CLI…) | `node_modules/` in this folder, created by `npm install` | the `venv` folder |
| **Pinned versions** | `package-lock.json` (committed) | `requirements.txt` with exact pins |
| **Clean reinstall** | `npm ci` (deletes `node_modules`, installs exactly what the lockfile says) | recreating the venv |
| **Rust crates** | `src-tauri/target/` (build output) and `~/.cargo` (download cache) | — |
| **Rust toolchain** | installed per user by `rustup` | `pyenv` |

Nothing needs "activating": `npm run …` and `npx …` always use this project's `node_modules`,
and `cargo` (called for you by `npm run tauri …`) always uses `src-tauri/Cargo.toml`.
Don't install any of the packages globally (`npm i -g`).

Both `node_modules/` and `src-tauri/target/` are git-ignored. Delete them to reset; `npm install` and the next
Tauri build recreate them. Expect `target/` to grow to a few GB.

Setting up from scratch on Windows:

```powershell
winget install OpenJS.NodeJS.LTS          # Node 20+ (developed on Node 24)
winget install Rustlang.Rustup            # Rust toolchain
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
# open a new terminal so PATH picks these up, then in the project folder:
npm ci
```

**PowerShell says "running scripts is disabled"?** PowerShell's execution policy is blocking `npm.ps1`. Either call
`npm.cmd` instead (e.g. `npm.cmd run tauri dev`), or allow local scripts once for your user:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Command Prompt and Git Bash aren't affected.

## Layout

```
src/core/          shared, framework-free engine (reused by the future website)
  randomizer.ts      rollTeam / rerollSlot / rollSolo — pure functions
  random.ts          seeded RNG (reproducible draws)
  heroSource.ts      hero + map rosters for the app
  data/schema.ts     validators for every external resource
  data/http.ts       fetch with timeout, retry, exponential backoff
  data/sync.ts       live → last-known-good cache → bundled snapshot
  names.ts, roles.ts, phrases.ts
src/data/          version-controlled snapshots written by `npm run sync:data`
scripts/sync-data.ts
src/widget/        compact widget        src/panel/  expanded panel
src/platform.ts    Tauri window calls; no-ops in a browser
src-tauri/         Tauri v2 shell
```

## Game data

All external data comes from the [OverFast API](https://overfast-api.tekrop.fr/docs)
(MIT, unofficial; it scrapes Blizzard's public pages such as the
[hero list](https://overwatch.blizzard.com/en-us/heroes/) and [hero rates](https://overwatch.blizzard.com/en-us/rates/)).
Its public instance allows 30 req/s per IP; the sync uses at most 3 concurrent requests.

```bash
npm run sync:data                # refresh src/data/*.json + src/data/quality-report.md
npm run sync:data -- --rollback  # restore the snapshot from before the last sync
```

| File | Contents |
| --- | --- |
| `heroes.json` | key, role, subrole, portrait URL, game modes, names (en-us, official zh-tw, maintained zh-cn) |
| `hero_details.json` | hitpoints, ability names + icon URLs (Blizzard's descriptions are not stored) |
| `maps.json`, `gamemodes.json`, `roles.json` | lists with screenshot/icon URLs |
| `stats_latest.json` | competitive PC pick/win/ban rate per hero, per region |
| `metadata.json`, `quality-report.md` | last sync per resource, failures, coverage gaps |

Rules the code enforces:

- **Drawing never waits for the network.** The app reads cache or snapshot synchronously and refreshes in the background (heroes daily, maps weekly).
- **Bad data never replaces good data.** Malformed items are dropped; a malformed or suspiciously small set is rejected and the last-known-good copy stays.
- **No invented numbers.** Missing stats stay missing. Per-hero win rates are never averaged into a team "win chance".
- **Not available anywhere:** patch notes (HTML page only, not synced yet) and composition-level statistics.

Images (portraits, map screenshots, icons) are loaded from Blizzard's CDN by URL and are not redistributed here.

Overwatch and its hero art are trademarks/copyright of Blizzard Entertainment;
this is an unofficial fan tool. The emblem is an original mark, not the Overwatch logo.
