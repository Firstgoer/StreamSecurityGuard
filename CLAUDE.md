# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run start      # Start the Electron app (full restart required for main-process changes)
npm run lint       # ESLint on all .ts/.tsx files
npm run ts-lint    # Type-check (filters node_modules noise)
npm test           # Run all Jest tests
npm test -- --testPathPattern=tests/layout   # Run a subset of tests
npm run make       # Package the app for distribution
```

**Important:** Hot reload only covers the renderer. Any change to `src/main.ts` or `src/main/` requires quitting (Cmd+Q) and running `npm run start` again.

## Architecture

StreamSecurityGuard is an Electron app that displays up to 20 simultaneous Twitch streams in a tiled layout. Each stream plays in its own isolated `WebContentsView` using hls.js.

### Process layout

```
BrowserWindow
├── uiShell (WebContentsView)  ← React UI, always on top (z-order)
└── slot 0..N (WebContentsView) ← one per stream, stacked below uiShell
```

The UI shell and each stream slot are separate `WebContentsView` instances inside a single `BrowserWindow`. `WebContentsManager` (`src/main/webcontents-manager.ts`) owns creation, destruction, z-ordering, and pixel bounds for all slot views.

### Main process (`src/main/`)

| File | Responsibility |
|------|---------------|
| `streamlink-manager.ts` | Shells out to the `streamlink` CLI to resolve HLS URLs. Adds `/opt/homebrew/bin` and `/usr/local/bin` to PATH. |
| `webcontents-manager.ts` | Lifecycle and bounds management for per-slot `WebContentsView` instances. |
| `session-store.ts` | Persists auth, sessions, presets, and preferences via `electron-store` (encrypted with key `ssg-v1`). |
| `twitch-client.ts` | Twitch OAuth login flow, token validation/refresh, following-list polling. |
| `ipc-handlers.ts` | All `ipcMain.handle` registrations. Single `startStream` function drives add/refresh/quality-change. |

### Renderer (`src/renderer/`)

State is managed with four Zustand stores:

- **`streamsStore`** — per-slot `StreamSlotState` (channel, quality, status, delay, mute, available qualities)
- **`layoutStore`** — `slotCount`, `mainSlot`, window dimensions
- **`audioStore`** — per-slot mute state; `multi` vs `single` audio mode
- **`uiStore`** — transient UI flags (editMode, settingsOpen, chatOpen, magnifiedSlot) plus persisted auth, presets, and preferences

`App.tsx` reads from all four stores, calls `computeLayout()`, and passes pixel bounds back to main via `window.electronAPI.updateBounds()`.

### Stream view (`src/stream-view/`)

Each slot loads `player.ts` + its own preload (`stream-view/preload.ts`). A custom `IpcLoader` for hls.js routes every HLS segment fetch through `IPC.PLAYER_FETCH_HLS` → main process `https.get` to avoid CORS. Hardware video decoding is disabled in `src/main.ts` to fix macOS compositor overlay issues with `WebContentsView`.

### IPC

All channel strings are defined in `src/shared/ipc-channels.ts` as the `IPC` const. Three categories:
- **Renderer → Main** (`ipcRenderer.invoke`): stream control, auth, prefs, session
- **Main → Renderer** (one-way push via `ui.send`): status updates, auth changes
- **Main → Stream view**: `PLAYER_LOAD`, `PLAYER_MUTE`, `PLAYER_PAUSE`, `PLAYER_RESUME`, `PLAYER_STOP`

The renderer preload (`src/preload.ts`) exposes `window.electronAPI`. The stream-view preload exposes `window.streamAPI`.

### Layout engine (`src/renderer/layout/`)

Pure functions in `compute-layout.ts` dispatch to different strategies based on slot count:
- 0 streams: empty
- 1 with main: fullscreen
- 2: 75/25 split
- 3–6: main top, secondary row bottom
- 7–20: L-shape (main large, secondaries along two sides)
- no main selected: equal grid

### Shared types (`src/shared/`)

`types.ts` defines all domain types (`StreamSlotState`, `Session`, `Preset`, `Preferences`, `StoredData`). `ipc-channels.ts` defines all IPC channel strings. Both are imported by main and renderer.

### Twitch tokens

Two indistinguishable 30-char tokens exist:
- **Helix OAuth token** (from our PKCE flow at `id.twitch.tv/oauth2/token`) — works for `api.twitch.tv` only (followed channels, user info, chat).
- **auth-token cookie** (from twitch.tv browser session) — works for `gql.twitch.tv` (video playback).

Streamlink's `--twitch-api-header=Authorization=OAuth ...` hits GQL, so our Helix token is rejected with `Unauthorized: The "Authorization" token is invalid`. **Do not pass our token to streamlink.**

### Adding a new persisted preference

Touches up to 9 files in order:
1. `src/shared/types.ts` — add field to `Preferences` (or `StoredData` for top-level keys)
2. `src/main/session-store.ts` — extend `DEFAULTS` + add getter/setter
3. `src/shared/ipc-channels.ts` — add `SET_*` channel
4. `src/main/ipc-handlers.ts` — `ipcMain.handle` for setter
5. `src/preload.ts` — expose on `electronAPI`
6. `src/main.ts` — pass in `prefs:init` send if needed
7. `src/renderer/store/ui-store.ts` — state + setter
8. `src/renderer/App.tsx` — wire in `onPrefsInit` callback
9. `src/renderer/components/SettingsPanel.tsx` — UI control

Note: `prefs:init` arrives before `loadSession` resolves in practice, so reading uiStore inside `loadSession.then()` for prefs set by `onPrefsInit` is safe.

### Changing slot count

Must update three things in order: `electronAPI.setSlotCount(boundsMap, removedSlots)` (main-side bounds + view teardown), then `layoutStore.setSlotCount(n)`, then `streamsStore.getState().setSlotCount(n)`. See `SettingsPanel.handleLoadPreset` for the canonical sequence (`computeLayout` → boundsMap → IPC → both stores → re-add streams).

### streamlink quirks

- Exit code 1 means stream offline **or** auth error — disambiguate by checking stderr for `unauthorized`.
- `streamlink --json twitch.tv/<channel>` lists available qualities; keys often have parenthetical suffixes like `"1080p60 (source)"` that need stripping.

### i18n

Translation files live in `src/shared/i18n/` (`en.ts` defines `Translations` type via `as const`; `ru.ts` must satisfy it — TS enforces completeness). Locale is stored in `uiStore` (`locale: 'en' | 'ru'`) and persisted via `SET_LOCALE` IPC → `SessionStore.setLocale`.

To translate a component: `import { useTranslation } from '../hooks/useTranslation'` → `const t = useTranslation()` → `{t('key')}`. Interpolation: `t('key').replace('{n}', String(value))`.

Any place that renders a raw `Quality` value must translate `'best'` → `t('quality_best')` and `'worst'` → `t('quality_worst')`; other quality strings (e.g. `'720p60'`) pass through unchanged.

## ESLint

- `argsIgnorePattern: '^_'` is configured — prefix unused params with `_` (e.g. `_key`, `_e`).
- `window.electronAPI` is typed as `any` with eslint-disable — remove explicit `: any` from `.then()` callbacks and event handlers; let TypeScript infer implicitly from the `any` source.
- hls.js: import only `Hls` as default plus types; access `Events`/`isSupported` via `Hls.Events` / `Hls.isSupported()`. The package's `.mjs` exports them but webpack here resolves the CJS `main`, where named imports come through as `undefined` at runtime (silent failure). Keep `// eslint-disable-next-line import/no-named-as-default` on the `import Hls`  line and `// eslint-disable-next-line import/no-named-as-default-member` on the `const Events = Hls.Events;` and `const isSupported = () => Hls.isSupported();` lines.
- `ElectronStore<StoredData>` — no `as any` needed in `.set()` calls; all our types satisfy `StoredData[key]` directly.

## Type checking

`npm run ts-lint` runs `scripts/ts-lint.js`, which uses TypeScript's compiler API to report **only semantic (type) errors** from files outside `node_modules` — same strategy fork-ts-checker-webpack-plugin uses. Plain `tsc --noEmit` is unusable: our pinned TS 4.5 can't parse declarations from modern packages like `@types/node@25` and `@sinclair/typebox`, and those 1200+ parse errors block all semantic checking of our own code. The webpack dev server's fork-ts-checker output already surfaces these errors during `npm start`; the script gives you the same view standalone.

## Tests

Tests live in `tests/` and use `ts-jest` with `isolatedModules: true` (no type-checking during test runs — use `npm run ts-lint` for that). `tests/__mocks__/` provides manual mocks for `electron` and `electron-store`. Tests cover layout algorithms (`tests/layout/`) and store logic (`tests/main/`, `tests/renderer/`).

## External dependency

`streamlink` must be installed and on PATH (`/opt/homebrew/bin` or `/usr/local/bin` on macOS). The app will show streams as offline/error if `streamlink` is missing.
