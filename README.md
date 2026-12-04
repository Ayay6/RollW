# RollW

A tiny Overwatch hero randomizer that floats on your desktop. Solo, five-stack or six-stack:
click the emblem, get your heroes.

> **中文版 · Chinese edition.** The app's interface and all of its lines are in Simplified Chinese.

![RollW rolling a five-stack](docs/rollw-roll.gif)

**中文简介**：守望先锋随机选英雄的桌面小挂件。Solo、五排或六排，点一下 OW 标志就抽；
展开面板还能问「这能玩？」，输了可以「赛博开庭」，看看锅扣谁头上。

## Download

**[⬇ Download RollW (Windows installer)](https://github.com/Ayay6/RollW/releases/latest/download/RollW-setup.exe)** · [all releases](https://github.com/Ayay6/RollW/releases)

Windows 10 / 11, 64-bit. Run `RollW-setup.exe`; it installs `RollW.exe` and puts a shortcut on the desktop.

The installer isn't code-signed yet, so Windows may say *"Windows protected your PC"*.
Click **More info → Run anyway**. It only asks the first time.

## Use

| Action | Does |
| --- | --- |
| Click the emblem | Roll heroes for every active, unlocked slot |
| Click a slot | Turn that role on/off |
| Right-click a portrait | Reroll just that hero |
| Double-click a portrait | Lock / unlock that hero |
| Click the role icon under a slot (六排) | Change its role: T → DPS → 奶 → 任意 (any hero) |
| Drag any empty spot | Move the widget |
| Team button left of the emblem (Solo) | Switch to a team: 五排 or 六排, whichever you used last |
| Person button left of the emblem (team) | Back to Solo |
| 5v5 / 6v6 toggle (team) | Switch between 五排 (5v5) and 六排 (6v6) |
| Chevron right of the emblem | Open the panel |
| ? in the top-left corner (hover) | Show every mouse action for the current mode |

No hero is picked twice in one team. 六排 keeps its own team, separate from 五排. Every launch starts in Solo with the dark widget, and 六排 starts as 2-2-2; your 五排 team and Solo roles are kept.

### The panel

- **抽法 (draw mode)**: 听天由命 (pure random), 想赢 (a sensible comp for the map), 独立科研 (everyone doing their own thing, but someone heals). Picking a different mode rolls right away.
- **地图 (map)**: none, a fixed map, or a random map each roll. Names in Chinese and English.
- **这能玩？**: a one-line verdict on the comp, plus four bars: 地图尊重程度, 团队意见统一度, 战略执行难度, 推车意愿.
  They are estimated from hero and map mechanics, **not** win rates.
- **赛博开庭**: lost? Someone gets a pot on their head, for a reason that fits their role (or none at all).
  「凭什么是我？」 appeals; the map, the cart or the randomizer can take the blame instead.
- **深色**: dark or light, for both the widget and the panel. **置顶**: keep the widget on top.

## Run

```bash
npm install
npm run dev        # browser preview at http://localhost:1420 (fake desktop backdrop)
npm test           # randomizer, analysis and dialogue tests
npm run tauri dev  # the real transparent, frameless, always-on-top window
npm run tauri build  # installer in src-tauri/target/release/bundle/nsis/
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
  names.ts, roles.ts
  intel/             comp analysis (这能玩？), draw modes, blame (赛博开庭), map profiles
  dialogue/          copy-pack line selector (conditions, priority, cooldown)
src/data/          version-controlled snapshots written by `npm run sync:data`,
                   plus the copy pack dialogue.zh-CN.json
scripts/sync-data.ts
src/widget/        compact widget        src/panel/  expanded panel
src/platform.ts    Tauri window calls; no-ops in a browser
src-tauri/         Tauri v2 shell (windows/installer-hooks.nsh adds the desktop shortcut)
notes/VOICE_AND_COPYWRITING.md   how the copy should sound, for anyone adding lines
docs/              README images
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

Overwatch, the Overwatch logo and its hero art are trademarks/copyright of Blizzard Entertainment.
RollW is an unofficial fan tool and is not affiliated with or endorsed by Blizzard.
