# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository. This file follows the [AGENTS.md](https://agents.md) convention; tool-specific entry points such as `CLAUDE.md` just import it, so edit this file only.

## Commands

```bash
npm run start      # Start the Electron app (full restart required for main-process changes)
npm run lint       # ESLint on all .ts/.tsx files
npm run ts-lint    # Type-check (tsc --noEmit)
npm test           # Run all Jest tests
npm run test:coverage  # Tests + coverage report; fails below 95% (statements/branches/functions/lines)
npm test -- --testPathPattern=tests/layout   # Run a subset of tests
npm run package    # Build the app into out/ (no installer)
npm run smoke-test # Launch the packaged app from out/ in self-check mode; exits 0 or 1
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
| `streamlink-manager.ts` | Shells out to `streamlink --json` (`resolve`: one run per start gives the multivariant playlist, each rendition's URL and the title/category); `playbackUrl` picks what to play. Adds `/opt/homebrew/bin` and `/usr/local/bin` to PATH (macOS/Linux). |
| `streamlink-resolver.ts` | Finds streamlink on PATH; on Windows, downloads and updates a managed portable build when it is missing (see streamlink quirks). |
| `webcontents-manager.ts` | Lifecycle and bounds management for per-slot `WebContentsView` instances. |
| `session-store.ts` | Persists auth, last session, presets, preferences, per-channel qualities, per-channel volumes and window bounds via `electron-store`. The store is encrypted with a random key kept in `userData/ssg-key.enc`, itself protected by Electron `safeStorage` (OS keychain/DPAPI); only when `safeStorage` is unavailable does it fall back to the fixed legacy key `ssg-v1`. |
| `twitch-client.ts` | Twitch OAuth login flow, token validation/refresh, following-list polling. |
| `ipc-handlers.ts` | All `ipcMain.handle` registrations. Single `startStream` function drives add/refresh/quality-change. |
| `http.ts` | The one HTTPS GET helper (`getBuffer`/`getJson`): keep-alive agent, 15 s idle timeout, `AbortSignal`, `HttpError(status)` on >= 400. Use it instead of hand-rolling `https.get`. |
| `chat-manager.ts` | The Twitch chat `WebContentsView` (partition `persist:chat`) with the 7TV extension, and the popped-out chat window (`popOut`, same session and `lockDown`). |
| `update-checker.ts` | Periodic streamlink update check (`UpdateChecker.check()`, shared while running, resolves a `StreamlinkUpdateCheck`); `fetchLatestRelease`; `UPDATE_CHECK_INTERVAL_MS` (30 min), the app updater's interval too. |
| `app-updates.ts` | `AppUpdates`: electron-updater (background download, `UPDATE_*` pushes), the manual check (`CHECK_FOR_UPDATES`) and "Restart to update" (`INSTALL_UPDATE`). See App updates. |
| `smoke-test.ts` | `--smoke-test` self-check mode for the packaged app (see Tests). |

### Renderer (`src/renderer/`)

State is managed with Zustand stores:

- **`streamsStore`** — per-slot `StreamSlotState` (channel, quality, status, delay, `behindLive`, mute, available qualities, `meta` title/category)
- **`layoutStore`** — `slotCount`, `mainSlot`, window dimensions
- **`audioStore`** — per-slot mute state; `multi` vs `single` audio mode
- **`uiStore`** — transient UI flags (editMode, settingsOpen, chatOpen, magnifiedSlot) plus persisted auth, presets, preferences, per-channel qualities (`streamQualities`, `getSavedQuality`) and volumes (`channelVolumes`, `getSavedVolume`)
- **`statsStore`** — latest player stats per slot (Stats panel)

`App.tsx` reads from the stores, calls `computeLayout()`, and passes pixel bounds back to main via `window.electronAPI.updateBounds(toBoundsMap(layout))`.

Actions that touch several stores plus IPC live in `src/renderer/actions/`: `applySlotsAndStreams` (`apply-preset.ts`, loading/importing a preset) and `toggleMute` / `syncAllMutes` (`audio.ts`; use them instead of calling `setMute` per slot), and the per-tile actions shared by tile buttons and keys (`tiles.ts`: `togglePause`, `refreshTile`, `setTileVolume` / `changeVolume`, `quickLook` / `endQuickLook`, `addTarget`, `chatTarget`), the per-channel volume memory (`channel-volume.ts`: `rememberChannelVolume`, `flushChannelVolumes`, `forgetChannelVolumes`), and edit mode's (`edit.ts`: `swapTiles` / `moveTile`, `replaceTileChannel`, `setTileCount`, `removeOneTile`). `StreamSlot`'s info card, stats card, volume control, offline card and loading spinner are in `components/stream-slot/`.

Tile states over the video: `loading` shows a small spinner inside the channel-name pill and spins the reload button's arrow (`.ssg-reloading` in `src/index.html`; quiet background retries send no `loading`, so they show neither); `offline`, `network_error` (amber) and `error` (red "Can't play") get a centred label from `OfflineCard`, whose extra line appears only on hover (retry countdown for `network_error`, the reason for `error`). The main tile's info card shows the stream's title (two lines at most) and category, then viewers and uptime only when logged in to Twitch, then the delay. Title and category come from Helix (`getStreamInfo`, fresher) when logged in, else from streamlink's `--json` metadata that main sends on every start (`STREAM_META` → `streamsStore` `meta`; `streamTitle` in `InfoCard.tsx` picks); without a login nothing is fetched. Secondary tiles add title and category to their native `title` tooltip only. The main tile's name pill has an "Open on Twitch" button (`ExternalLink`, shown on hover / keyboard focus, colours from `.ssg-open-link` in `src/index.html`) that opens `https://www.twitch.tv/<channel>` via `openExternal`; it stops click, double-click, mouse-down and context-menu propagation so it never triggers tile gestures.

More pill and tile signals (all shown, never acted on):
- **Back live**: `streamsStore.setStatus` marks a slot `wasDead` on `offline` / `network_error`; the next `playing` (through any `loading`, so a background retry, the offline re-check or a user refresh of a dead tile) stamps `backLiveAt` (epoch ms). A first start, a refresh from playing or an `error` in between do not. The pill gets a green ring and dot for `BACK_LIVE_GLOW_MS` (8 s) counted from the stamp (`useBackLiveGlow` in `StreamSlot`), then the ring fades out by CSS transition. `backLiveAt` is the hook for anything else that wants the event (e.g. a window title). A new channel in the tile clears both fields.
- **Frozen picture**: the player reads `totalVideoFrames` with every delay sample (2 s); `FrozenDetector` (`stream-view/frozen.ts`) reports `PLAYER_FROZEN_REPORT` → main → `STREAM_FROZEN` → `streamsStore.frozen` when the counter stood still for 10 s while playing (not paused, page visible), and clears at the next frame or on any restart. A still BRB screen still renders frames, so it never counts. `frozen` is kept only while `playing`. A blue `Snowflake` sits in the pill (like the amber behind-live clock) and the reload button gets the same highlight in blue; frozen wins the reload label over behind-live.
- **Display name**: streamlink's `metadata.author` arrives in `StreamMeta.author`; `displayName(login, meta)` (`src/renderer/display-name.ts`) shows it in the pill, `OfflineCard`, tile aria labels, quick look and edit mode when it is only a capitalisation of the login, else the login (CJK names, before metadata arrives). Everything functional (URLs, storage keys, comparisons, the edit-mode input) keeps the login.
- **Rendition on screen**: on `LEVEL_SWITCHED` the player sends the level name on change (`PLAYER_LEVEL_REPORT` → `STREAM_LEVEL` → `streamsStore.playingLevel`; master playlists only; cleared on `loading` / dead statuses). With quality `auto` / `match` the picker's current row reads "Auto · 720p60" and the main tile's info card shows it small and muted beside the delay. Small tiles get nothing.
- **Tile numbers**: after a digit or arrow key every tile up to 10 shows its number (0 for the tenth) top-left for `TILE_NUMBERS_MS` (1.5 s), then fades (`gestureStore.numbersShown`, `actions/wall-keys.ts`). Never on mouse use.

Drag to swap, on the wall (`actions/tile-drag.ts`): a left mouse-down on a tile with a stream (not on its buttons, slider, hover controls or picker: `dragStartsOn`) starts watching; only after the pointer moves `DRAG_TOLERANCE` (8 px) is it a drag, so clicks and double-clicks are unchanged. The dragged tile dims, a ghost of its name follows the pointer, and the tile under it (`gestureStore.hoveredSlot`, set by each tile's mouseenter/leave) is outlined. Releasing over another tile calls `dropTile`: `swapTiles` (no restart), then, if either tile was the main one, `makeMain` on the main position, so the stream dropped there becomes main and the old main takes the other place (as a click would, mutes included). Releasing on the same tile or outside any tile, Esc (handled in the capture phase, so nothing else sees it) or window blur cancels; the click the browser sends after a drag's mouse-up is swallowed. No drags while quick look, edit mode or any dialog is open (`canDragTiles`), and none from empty tiles. Right-hold, middle-click and the Open-on-Twitch button use other buttons or stop mouse-down, so they never meet the drag.

Far behind live: `streamsStore.setDelay` keeps `behindLive` with hysteresis (`renderer/behind-live.ts`: on above 30 s, off below 25 s; reset by a new channel). While it is on and the tile is `playing` (never paused), the name pill shows a small amber `Clock` icon whose `title`/`aria-label` give the delay (`slot_behindLive`, "45s behind live"), the reload button gets an amber ring and icon with the reason in its label (`a11y_refreshBehind`), and the main card's delay is amber. Nothing reloads by itself: the user clicks reload (or R), which restarts at live. Seconds are written attached to the number in both locales ("45s", «45с»).

There is one Add streams panel: `components/add-streams/AddStreamsDialog.tsx`, rendered by `App` while `uiStore.addStreams` (`{ slot, tab }`) is set; open it with `uiStore.openAddStreams(slot?, tab?)`, close with `closeAddStreams()`. Its tabs (`role=tablist/tab/tabpanel`, arrows/Home/End) are Channel (name or Twitch link; empty, invalid or already-on-screen names show an inline error; up to 10 "Recent" chips from main's `recentChannels` list, `RECENT_CHANNELS_GET`, minus channels on screen; a chip adds like typing it and pressing Add. Main records every `ADD_STREAM` channel there, newest first, 20 kept), Following live (Helix live follows with category and viewers; channels already in a tile are marked "on screen" and disabled; logged out it shows a text hint only, never the login; pointing at or focusing a row shows a 192x108 preview from its Helix `thumbnail_url` at 320x180, loaded only then, `position: fixed` above the row, hidden on scroll or image error; only `https://static-cdn.jtvnw.net/` templates are used) and Paste list (the old import: list name optional, "Load" without a name, "Save & load" with one, via `applySlotsAndStreams`). It is opened by an empty tile (click or Enter, for that tile), the A key, the top bar's `+`, edit mode's add button, Settings → Streams "Import list" (Paste list tab), and a first run with no streams (Paste list tab; the only thing that opens on its own). Each tab's content scrolls in its own body (`styles.panelBody`) while its action row (Add / Load button and the grow notice, `styles.panelFooter`) stays pinned at the bottom of the dialog, so a long Following live list never pushes them out of view. When more streams are picked than free tiles, `GrowTilesNotice` offers to add the missing tiles (`actions/add-streams.ts` `addTiles`, which keeps main and every stream). Adding (`addChannels`) fills the tile it was opened for first, mutes each new stream, pauses nothing and never changes the main tile. Esc closes only the panel (App handles it before anything else, so edit mode or Settings under it stay open); focus returns to the opener, else to its tile. Channel names are parsed by `channelFromInput` and checked by `isValidChannel` (`src/renderer/channel-input.ts`).

Edit mode (`EditMode.tsx`) lists the tiles. Clicking a channel name edits it in place (Enter or blur commits, Esc cancels; input goes through `channelFromInput` in `src/renderer/channel-input.ts`, so a twitch.tv link becomes its login): only that tile restarts, at the new channel's saved quality, and an unchanged name does nothing. Up/down buttons (focus follows the moved row) and drag handles reorder tiles. "−" removes the last empty tile first (later streams move up a tile); when every tile has a stream it asks inline before stopping the last one.

Reordering never restarts a playing stream. `swapTiles(a, b)` calls `electronAPI.swapStreams` (`SWAP_STREAMS`) first: main swaps the two `WebContentsView`s (`WebContentsManager.swapViews`, each takes the other position's bounds) and everything it keys by slot (stream, delay, pause time, user pause, quiet start, and `StreamRecovery.swap` for retries and paused checks). Only then does the renderer swap `streamsStore`, `audioStore` (mute set, audio source, main), `statsStore`, the hold-S solo (`swapSolo`) and `layoutStore.mainSlot` (the main tile follows its stream), so a report main sent before the swap still lands on the old index. The one exception: a start that has not yet sent `PLAYER_LOAD` cannot move, so main restarts it quietly at its new slot; nothing is sent to the UI from the swap handler. Any new per-slot state in main or the renderer must be swapped there too.

Volumes are remembered per channel (`channelVolumes: Record<string, number>` in `StoredData`, keyed by lowercased login, 0–1; never the mute state). `setTileVolume` (slider, `+` / `−`) calls `rememberChannelVolume` for the tile's channel (an empty tile saves nothing): uiStore gets it at once, while the write to main (`SET_CHANNEL_VOLUME`) waits until the value has settled for 400 ms (`CHANNEL_VOLUME_SAVE_DELAY`), and App's `beforeunload` calls `flushChannelVolumes` with the session save. The map arrives as the last `PREFS_INIT` argument. Every start of a channel in a tile passes `uiStore.getSavedVolume(channel)` as `streamsStore.setChannel`'s fourth argument (a new channel otherwise starts at 1; the same channel keeps its volume): `addChannels`, `replaceTileChannel`, `applySlotsAndStreams` and the session restore, where the remembered volume wins and the session's per-tile `volumes` is only the fallback. The player gets it from the existing `playing` handler in App, which sends the slot's volume. Settings → Audio "Saved volume → Clear all" (`CLEAR_CHANNEL_VOLUMES`) forgets them without touching playing streams. Any new path that starts a channel must pass the saved volume too.

Push events: every `electronAPI.on*` returns an unsubscribe function; an effect that subscribes must return it as cleanup. App is the only subscriber (it fans stats out to `statsStore`, so tiles do not subscribe one by one).

### Stream view (`src/stream-view/`)

Each slot loads `player.ts` + its own preload (`stream-view/preload.ts`). A custom `IpcLoader` for hls.js routes every HLS fetch (the multivariant playlist on `usher.ttvnw.net`, rendition playlists, segments) through `IPC.PLAYER_FETCH_HLS` → main process `getBuffer` (`src/main/http.ts`) to avoid CORS. It answers `{ data, ttfbMs }` (`HlsFetchResult`): the body arrives in one piece, so the loader sets hls.js's `loading.first` from main's time to first byte; without it hls.js's bandwidth estimate (and so ABR) is wrong. Each fetch carries a request id; `loader.abort()` sends `PLAYER_ABORT_HLS` so main destroys the request. Each rendition playlist carries its own `X-SERVER-TIME`, so the player keeps a set of server times already sampled (switching back to a rendition is not a new clock sample).

Quality (`Quality`: `auto`, `match`, `best`, `worst` or a rendition name such as `1080p60`; old saved values like `720p30` stay valid). With a multivariant playlist (`PLAYER_LOAD` option `master: true`) the player chooses the rendition itself; the pure logic is `stream-view/levels.ts` (hls.js sorts levels by height, then frame rate, so a higher index is a higher rendition): names come from `IVS-NAME`, a missing named quality takes the nearest lower one, `fitLevel` is the lowest level at least ~90 % as tall as the letterboxed picture in device pixels (CSS size × `devicePixelRatio`; the view fills the tile, so `window.innerWidth/innerHeight` is the tile). `auto` = hls.js ABR uncapped; `match` = ABR with `autoLevelCapping` at the fit level (the app's own capping, not hls.js's `capLevelToPlayerSize`, whose growth only nudges ABR). Both start at the fit level (`startLevel`) instead of hls.js's 500 kbps guess. On MANIFEST_PARSED the player reports its level names (`PLAYER_LEVELS_REPORT` → main → `STREAM_QUALITIES`). A quality change on a master-playlist slot is `PLAYER_SET_QUALITY` (no restart): pinned levels use `hls.nextLevel` (switch at the next fragment, buffer ahead flushed, no black frame); entering ABR below the target forces `nextAutoLevel` + `nextLevel = -1`. When the tile grows (becomes main, quick look, swap; window `resize`, debounced 100 ms), `resizeAction` jumps straight to the new fit level the same way; when it shrinks only the cap drops, so buffered quality plays out. Measured on a real stream (Retina, 12 tiles): 360p → 1080p60 in 2.7 s after promotion, 720p60 → 1080p60 in 1.6 s; the player logs `showing <level> (x s after the tile grew)`. Resuming a slot that would be more than 60 s behind live reloads it instead (`resumeSlot` in `ipc-handlers.ts`). Low latency (`Preferences.lowLatency`) is applied by the player, not streamlink: `startStream` reads it, and the catch-up preference (`Preferences.catchUp`, Settings → Playback → Catch up to live, on by default; missing in older data means on), when the stream starts and sends both as `PLAYER_LOAD`'s second argument (`{ lowLatency, catchUp }`). `hlsConfig` (`stream-view/hls-config.ts`) turns them into hls.js options: low latency sits `liveSyncDuration` 3 s behind the edge, normal mode keeps hls.js's default distance (3 target durations). Catch-up is the app's own, not hls.js's: hls.js's `maxLiveSyncPlaybackRate` stays 1 (so it never touches the rate), because hls.js only speeds up within about one target duration of its target and treats anything further behind as DVR viewing, so it never closed a resumed pause or stalls that added up. Instead the player, at every delay sample (2 s), sets `video.playbackRate` to `nextPlaybackRate` (`hls-config.ts`): `catchUpRate` (1.1× low latency, 1.05× normal, 1 when off) while more than 1 s behind hls.js's `targetLatency` (by `hls.latency`), until within 0.25 s, never with under 1 s buffered and never while paused. Nothing ever seeks forward: `liveMaxLatencyDuration(Count)` stays unset. A low-latency change applies on the next start/refresh of a tile. A catch-up change applies at once: `SET_CATCH_UP` sends `PLAYER_CATCH_UP` to every view (`WebContentsManager.sendToAll`); the next sample uses it, and turning it off resets a sped-up video to 1× right away. `--twitch-low-latency` is still passed to streamlink but does nothing with `--stream-url`. Playback stats (`sampleStats`) include `fps`: rendered frames (`getVideoPlaybackQuality().totalVideoFrames`) per second since the previous sample (`stream-view/fps.ts`), absent on the first sample after a start or after stats are switched on. The delay shown on tiles is `computeDelay` (`stream-view/delay.ts`): Twitch's time now minus hls.js `playingDate`, the EXT-X-PROGRAM-DATE-TIME of the frame on screen (it equals `ingest_r`, when Twitch received the segment), sampled every 2 s. "Twitch's time now" is `Date.now()` corrected by `ClockOffset`: the loader (`noteTimestamps` in `player.ts`) reads each playlist's `X-SERVER-TIME` (the playlist session's creation time; it repeats unchanged on every refresh, so only a new value is a sample, i.e. one per start/refresh) against the request's local midpoint, keeps the median of the last 5, and applies it only beyond 1 s (the server time is written ~0.5 s before sending). Without it a computer clock running slow made the delay read low by that much. The loader also scans the start of each segment for Twitch's `ld_lat_data` ID3 JSON; when `broadc_s` (the broadcaster's own time) is set, `ingest_r - broadc_s` is added, covering the streamer's encode/upload. OBS sends 0 there, so for most streams that part stays unmeasured. Do not go back to `liveSyncPosition - currentTime`: that is the distance from hls.js's sync point, which itself sits behind the live edge, so it read 10 s to minutes low. It remains only as the fallback for a playlist without dates. Hardware acceleration is a user preference (`hardwareAcceleration`, on by default; turning it off helps when streams flicker or go black): `src/main.ts` reads it synchronously from `userData/hw-prefs.json` before the app is ready and either adds the GPU/video-decode switches or calls `app.disableHardwareAcceleration()`, so a change applies only after a restart.

Dead streams recover in two layers. In the player, a fatal hls.js error first gets hls.js's own recovery (`recoverMediaError()` / `startLoad()`, a few attempts each, decided by `stream-view/hls-recovery.ts`); only then does it report `network_error`. In main, `StreamRecovery` (`src/main/stream-recovery.ts`) sees every slot status that goes through `sendStatus` in `ipc-handlers.ts`: `network_error` retries with backoff 10 s → 20 s → … capped at 5 min, `offline` is re-checked every 5 min. A retry is `startStream` started quietly (no `loading` flash). `playing` drops a pending retry, but the backoff resets only after 60 s of uninterrupted playing (any other status first cancels that reset), so a flapping stream keeps backing off. Retries wait out edit mode; a user restart (`userStart`: add/refresh/quality), removal or a slot-count cut cancel the schedule. User-paused slots are never retried: instead, once a minute (skipped in edit mode, no countdown) `checkLive` resolves the channel's URL with streamlink without playing it; if it went offline the view is dropped, the pause released and the slot marked `offline`, so the 5-min offline schedule starts it when it is live again. Still live: left paused and untouched. A paused slot whose player reports `network_error`/`offline` is released into the normal schedule too. Resume, restart, removal and slot-count cuts stop the check, and a result that comes back after that is dropped. Main pushes the due time on `STREAM_RETRY`; `StreamSlot` shows a "Retrying in m:ss" countdown only for `network_error` (not `offline`), only while the tile is hovered or keyboard-focused, and only once the retry is under 5 min away.

The window title (`useWindowTitle` → `SET_WINDOW_TITLE` → `BrowserWindow.setTitle`; the UI shell's `document.title` is not the window's) is `windowTitle` in `src/renderer/stream-counts.ts`: "<main channel> — 6 live · 1 offline", sent only when the text changes. When a tile gets a newer `backLiveAt` while `document.hasFocus()` is false, the title is "● <displayName> is live" for `BACK_LIVE_TITLE_MS` (8 s; the newest stamp wins and restarts it; `latestBackLive` in `stream-counts.ts`), then the counts again. Stamps already there at mount are ignored.

### IPC

All channel strings are defined in `src/shared/ipc-channels.ts` as the `IPC` const. Four categories:
- **Renderer → Main** (`ipcRenderer.invoke`): stream control, auth, prefs, session
- **Main → Renderer** (one-way push via `ui.send`): status updates (incl. `STREAM_RETRY` next-retry times, `STREAM_QUALITIES` renditions, `STREAM_META` title/category/display name, `STREAM_LEVEL` rendition on screen, `STREAM_FROZEN`), auth changes, `PREFS_INIT`
- **Main → Stream view**: `PLAYER_LOAD` (url + `PlayerLoadOptions`: lowLatency, catchUp, quality, master), `PLAYER_SET_QUALITY`, `PLAYER_MUTE` (muted, optional `fade`), `PLAYER_VOLUME`, `PLAYER_PAUSE`, `PLAYER_RESUME`, `PLAYER_STATS_TOGGLE`, `PLAYER_CATCH_UP`
- **Stream view → Main**: `PLAYER_FETCH_HLS` (invoke) and the `PLAYER_*_REPORT` channels (delay, status, stats, levels, level, frozen)

Sound: the player's mute and volume go through `AudioFader` (`stream-view/audio-fade.ts`). Plain `PLAYER_MUTE` / `PLAYER_VOLUME` are instant. Only single mode moving the sound to another tile (`toggleMute` → `syncAllMutes(true)` → `setMute(slot, muted, true)` → `SET_MUTE` with `fade` → `PLAYER_MUTE` with `true`) ramps: the old source fades to 0 then mutes, the new one unmutes at 0 and rises to the tile's own volume, over `FADE_MS` (100 ms; the owner wants it short so no sound is skipped). A new mute order cuts a running fade; a volume change during a fade-in becomes its target. Multi mode toggles, volume changes and hold-S stay instant.

The renderer preload (`src/preload.ts`) exposes `window.electronAPI`; it imports types only from `src/shared/`, never from renderer modules. The stream-view preload exposes `window.streamAPI`.

### Layout engine (`src/renderer/layout/`)

Pure functions in `compute-layout.ts` dispatch to different strategies based on slot count:
- 0 streams: empty
- 1 with main: fullscreen
- 2–3: main left (75%), secondaries stacked on the right
- 4–6: main top, secondary row bottom
- 7–20: L-shape (main large, secondaries along two sides)
- no main selected: equal grid

The chat column (`layout/chat-panel.ts`) takes `clampChatWidth(uiStore.chatWidth, windowWidth)` px at the right edge only while the chat is shown (`isChatShown`): 260–600 px (`CHAT_WIDTH_MIN`/`MAX`), never leaving the streams under `MIN_STREAMS_WIDTH` (480). `chatPanelRects` splits it into a 6 px drag handle on its left edge (full height), a 48 px header above the chat (channel, reset width, pop out, hide) and the native chat view below the header. Handle and header are UI-shell strips the layout reserves: nothing of the UI shell may be drawn over the chat view (it would be hidden under it), and chat controls must not be drawn over streams. The top bar spans only the main tile, so it never reaches the chat column. `ChatPanelChrome` draws both strips: dragging sets `uiStore.chatResizing` (App then calls `setModalOpen(true)`, so the UI shell is above the chat view and keeps the pointer), width updates are throttled to `RESIZE_THROTTLE_MS` (32 ms) and the width is saved once at the end (`SET_CHAT_PANEL_WIDTH`, `Preferences.chatPanelWidth`); arrows/Home/End on the focused handle and double-click (reset) work too. `ChatManager.applyZOrder` never moves the UI shell (that would end its pointer capture): for a modal it re-inserts the chat view just below it. The pop-out button opens `ChatManager.popOut(channel)`: one window at most (reused and switched on the next pop-out), on `persist:chat` with `lockDown`, bounds saved on close (`chatPopoutBounds`) and reused while they are still on a display. It stays on the channel it was opened for (the panel follows main); the panel closes when it pops out and C reopens it. Closing the main window closes the pop-out (`win.on('close')` in `main.ts`), so it never keeps the app running.

### Shared types (`src/shared/`)

`types.ts` defines all domain types (`StreamSlotState`, `Session`, `Preset`, `Preferences`, `StoredData`, `SlotBounds`, IPC payloads such as `StreamStats`, `StreamInfo`, `StreamlinkStatus`, `AvailableUpdates`, `PublicAuth`). `ipc-channels.ts` defines all IPC channel strings. Both are imported by main and renderer. `renderer-logger.ts` routes console output to electron-log; both renderer bundles (UI shell, stream view) import it first.

### Twitch tokens

Two indistinguishable 30-char tokens exist:
- **Helix OAuth token** (from our Device Code Flow at `id.twitch.tv/oauth2/device` → `/oauth2/token`) — works for `api.twitch.tv` only (followed channels, user info, chat).
- **auth-token cookie** (from twitch.tv browser session) — works for `gql.twitch.tv` (video playback).

Streamlink's `--twitch-api-header=Authorization=OAuth ...` hits GQL, so our Helix token is rejected with `Unauthorized: The "Authorization" token is invalid`. **Do not pass our token to streamlink.**

So streamlink runs without any token, and a streamlink `unauthorized` error (see streamlink quirks) is just an error for that one slot: no token refresh, no reload of other slots.

The tokens never leave the main process. The renderer only gets `PublicAuth` (`username`, `avatar`) via `toPublicAuth` (`src/shared/auth.ts`) on `AUTH_GET` and `AUTH_CHANGED`; anything that needs a token (Helix calls, refresh) lives in `twitch-client.ts`.

The Twitch app is a **Public** client: there is no client secret, and none may be added. Anything `webpack.plugins.ts` defines is inlined into the shipped bundle, so only `TWITCH_CLIENT_ID` belongs there. Public-client refresh tokens are single-use (30-day expiry), so `validateAndRefresh` shares one in-flight refresh between concurrent callers.

### Adding a new persisted preference

Touches up to 9 files in order:
1. `src/shared/types.ts` — add field to `Preferences` (or `StoredData` for top-level keys)
2. `src/main/session-store.ts` — extend `DEFAULTS` + add getter/setter
3. `src/shared/ipc-channels.ts` — add `SET_*` channel
4. `src/main/ipc-handlers.ts` — `ipcMain.handle` for setter
5. `src/preload.ts` — expose on `electronAPI`
6. `src/main.ts` — pass in the `IPC.PREFS_INIT` send if needed
7. `src/renderer/store/ui-store.ts` — state + setter
8. `src/renderer/App.tsx` — wire in `onPrefsInit` callback
9. `src/renderer/components/SettingsPanel.tsx` — UI control

Window-level preferences are applied by main at startup in `createWindow` (e.g. `alwaysOnTop`, toggled by the top bar pin; its setter is the existing `SET_ALWAYS_ON_TOP` channel, which applies and persists).

The top bar shows only stream counts (plus "N offline" / "N errors" chips when non-zero, errors = `error` + `network_error`; a click runs `actions/highlight.ts` `highlightTiles`: focus the first matching tile and outline all of them for 2 s via `uiStore.highlightSlots` / `TileHighlights`) and update states that need or report something (download progress, "Restart to update", streamlink updating, failure link, "Updated to v…" for the first minute after an update). App/streamlink versions, release links and "Check for updates" live in Settings → About.

### App updates

Updates never interrupt viewing: they download in the background, nothing pops up over the streams, and the app restarts only when the user clicks "Restart to update" (top bar, Settings → About, or hardware acceleration's "Restart now" while an update is ready). `AppUpdates` (`src/main/app-updates.ts`) owns it.
- electron-updater runs only in the packaged Windows build (`app.isPackaged && win32`; releases ship only the Windows installer). Elsewhere (macOS, Linux, dev) the app has no background app check.
- **Check for updates** (Settings → About, `actions/updates.ts` `checkForUpdates` → `CHECK_FOR_UPDATES` → `UpdateCheckResult`) checks the app and streamlink at once. A check already running (manual or the 30-min one) is shared, never started twice, on both sides (`AppUpdates.check`, `UpdateChecker.check`). The app part: Windows packaged asks electron-updater (`upToDate`, `downloading`, `ready`, `failed`); elsewhere it compares `app.getVersion()` with the latest GitHub release (`available` + release link, no push, so the top bar stays out of it). `UpdateCheck.tsx`'s `updateStatus` turns the result plus the store's pushed state (`updateProgress`, `updateReady`, `updateFailed`) into one inline state: Checking… / You're up to date / Downloading v… n% / v… is ready + Restart to update / v… available (link) / Streamlink update found / Couldn't check for updates. A downloading or ready update shows there even without a manual check. Background failures stay quiet as before (`UPDATE_FAILED` matters only once an update is known); only a manual check shows "Couldn't check".
- **Restart to update** (`actions/updates.ts` `installUpdate` → `INSTALL_UPDATE`): the UI shows `InstallingUpdateCard` (over everything, `zIndex.installingUpdate`, chat sent below, shortcuts off) and main calls `quitAndInstall(false, true)` after `INSTALL_DELAY_MS` (1.5 s). That is a normal quit, so window bounds and the session are saved as on any quit. A failure (`UPDATE_FAILED`) takes the card down and allows another try.
- The installer runs **visibly but click-free**: `quitAndInstall(false, true)` starts it with `--updated --force-run` (no `/S`). `assets/installer.nsh` (`nsis.include` in `electron-builder.yml`) makes an update skip the install-mode page (`customInstallMode` keeps the existing mode) and the finish page (`customFinishPage`: same page for fresh installs, but its pre function starts the app and aborts when updating); the folder page is already skipped by electron-builder for updates, and MUI auto-advances past the progress page. So an update shows only a progress window and reopens the app; fresh installs are unchanged. The installer that runs is the **new** version's, so this applies to updates to releases built with the include (the first release containing it onward). Never drop the include while `install()` passes `isSilent: false`, or updates would stop on wizard pages. Quitting without clicking still installs silently on quit (`autoInstallOnAppQuit`, `/S`, no relaunch).
- **Updated to v…**: `SessionStore.recordRunVersion` (top-level `lastRunVersion`) returns the version on the first launch after an update (null on the first launch ever and on downgrades); it reaches the UI as `AppInfo.updatedTo` (`APP_INFO_GET`) and shows in Settings → About for the session and in the top bar for a minute.

Note: `PREFS_INIT` arrives before `loadSession` resolves in practice, so reading uiStore inside `loadSession.then()` for prefs set by `onPrefsInit` is safe.

Settings → About's versions do not depend on a push: App also pulls `electronAPI.getAppInfo()` (`APP_INFO_GET` → `{ appVersion, streamlinkStatus, updatedTo }`, the status being `StreamlinkResolver.status`, the last one it pushed, or null before its first) on mount, so a renderer reload or a push sent before App subscribed never leaves "…". The `PREFS_INIT` and `STREAMLINK_STATUS` pushes stay.

### Changing slot count

Must update three things in order: `electronAPI.setSlotCount(boundsMap, removedSlots)` (main-side bounds + view teardown), then `layoutStore.setSlotCount(n)`, then `streamsStore.getState().setSlotCount(n)`. See `applySlotsAndStreams` (`src/renderer/actions/apply-preset.ts`, used by Settings' preset load and the Add streams panel's Paste list tab; `setTileCount` in `actions/edit.ts` changes the count keeping streams; the panel's `addTiles` uses it) for the canonical sequence (`computeLayout` → `toBoundsMap` → IPC → both stores → re-add streams, each muted). Presets are read from `uiStore.presets`; there is no load-preset IPC.

### streamlink quirks

- On Windows, when streamlink is not on PATH, `StreamlinkResolver` downloads the official portable build into `userData/streamlink/build-<timestamp>/` and records it in `active.json`. That copy is "managed": `UpdateChecker` calls `resolver.update()` instead of showing the GitHub link, which installs the newer build into a fresh folder, verifies it runs, then switches `StreamlinkManager` to it (playing streams are not interrupted). A streamlink the user installed on PATH is never modified.

- One `streamlink --json twitch.tv/<channel>` per start: `{ metadata: { title, category, … }, streams: { audio_only, 160p, …, 1080p60, worst, best } }`, each stream `{ url, master }`, where `master` is Twitch's multivariant playlist (same for every stream). Main plays `master` (`playbackUrl`); only without one does it play the chosen rendition's `url` (nearest lower, else `best`) and send streamlink's names as `STREAM_QUALITIES`. A quality change on a master slot never re-runs streamlink (`SET_QUALITY` → `PLAYER_SET_QUALITY`, tracked by `masterSlots` in `ipc-handlers.ts`, dropped on a new start, removal or dead status, swapped by `SWAP_STREAMS`); the fallback, a dead tile or a start still loading restarts as before. Streamlink has no "auto" stream: `auto`/`match` exist only in the player.
- Exit code 1 means stream offline **or** auth error. With `--json` the message is on stdout as `{"error": "..."}` (stderr is usually empty), so both are checked: `unauthorized` (shown as a plain `error`, not `offline`), network failures (`NETWORK_ERROR`), `No plugin can handle URL` (a name Twitch can't have) rejects with `NOT_FOUND`, anything else `STREAM_OFFLINE`.
- Error reasons: an `error` status from `startStream` carries a `StreamErrorReason` as a third `STREAM_STATUS` argument (`sendStatus(slot, 'error', reason)`): `unauthorized`, `not_found` (`NOT_FOUND`), `streamlink_missing` (execFile `ENOENT`) or `unknown`. Other statuses go without one; a player-reported `error` arrives without one and the renderer treats it as `unknown` (`streamsStore.setStatus` keeps `errorReason` only while the status is `error`). Reasons are translated in the renderer (`slot_errorReason_*`).
- `resolve(channel, lowLatency, slotIndex)` tracks the slot's streamlink process: a new start on the slot, `killSlot` (remove, slot-count cut) or `killAll` kills it, and the killed run rejects with `CANCELLED` so a late result never overrides a newer start; `startStream` ignores `CANCELLED` (no status, no recovery scheduling). `unauthorized` and other start failures go through `sendStatus` as `error`, which ends any recovery schedule.
- Stream keys and level names often have parenthetical suffixes like `"1080p60 (source)"`; `cleanQualityName` / `namedQualities` (`src/shared/quality.ts`) strip them and sort renditions highest first (the renderer gets clean names). The quality picker shows `qualityChoices(available)`: Auto, Match tile size, Best, the channel's renditions (the usual list until known), Worst.

### i18n

Translation files live in `src/shared/i18n/` (`en.ts` defines `Translations` type via `as const`; `ru.ts` must satisfy it — TS enforces completeness). Locale is stored in `uiStore` (`locale: 'en' | 'ru'`) and persisted via `SET_LOCALE` IPC → `SessionStore.setLocale`.

To translate a component: `import { useTranslation } from '../hooks/useTranslation'` → `const t = useTranslation()` → `{t('key')}`. Interpolation: `t('key').replace('{n}', String(value))`.

Counted strings use plural keys: `<base>_one` and `<base>_other` in every locale, plus `<base>_few` / `<base>_many` in `ru.ts` (typed by `LocaleTranslations`). Render them with `const plural = usePlural()` → `plural('edit_slots', n).replace('{n}', String(n))`, or `t(pluralKey(base, n, locale))` where only `t` and `locale` are at hand (`src/shared/i18n/plural.ts`, built on `Intl.PluralRules`). English UI text is sentence case and calls a video cell a "tile" (Russian: «слот»).

Any place that renders a raw `Quality` value must go through `displayQuality(q, t)` (`src/renderer/display-quality.ts`): it translates `'auto'` (Auto / Авто), `'match'` (Match tile size / По размеру окна), `'best'` / `'worst'`; other quality strings (e.g. `'720p60'`) pass through unchanged.

## Security

`src/main/url-policy.ts` holds the URL rules; keep new code on them:
- **`PLAYER_FETCH_HLS`** fetches only `https` URLs on `ttvnw.net`, `live-video.net` or `twitch.tv` (and subdomains), with no port or credentials; anything else is refused before any request. Real streams use `<pop>.playlist.ttvnw.net` playlists and `<id>.j.cloudfront.hls.ttvnw.net` segments. `getBuffer` does not follow redirects, so the check on the request URL is enough. If Twitch moves to a new host, playback fails with `[hls] refused fetch` in the log: add the domain to `HLS_DOMAINS` (and its test).
- The missing-streamlink banner (TopBar) has "How to install" (`STREAMLINK_INSTALL_URL` on streamlink.github.io), on macOS a copyable `brew install streamlink`, and "Check again" (`STREAMLINK_RECHECK` → `StreamlinkResolver.resolve()` again, which shares a check already running; tiles that failed with `streamlink_missing` are refreshed once it is found).
- **`OPEN_EXTERNAL`** opens only `https` links to `EXTERNAL_HOSTS` (github.com, twitch.tv, www.twitch.tv, streamlink.github.io). Add a host there when the UI links somewhere new.
- **Chat view and pop-out** (`chat-manager.ts` `lockDown`, applied to both): popups are denied and `https` links open in the default browser (any host, since chat links go anywhere); only Twitch login pages open in-app, in a sandboxed window on the chat session. Navigation off `https://*.twitch.tv` is blocked. `lockDown` restricts only top-level navigation and popups: subresources, XHR/fetch and websockets from the chat page and its extensions are not filtered, and they must stay reachable (7TV `api.7tv.app` / `cdn.7tv.app`, BTTV `api.betterttv.net` / `cdn.betterttv.net`, FFZ `api.frankerfacez.com` / `cdn.frankerfacez.com`, `api.chatterino.com`, Twitch `irc-ws.chat.twitch.tv` and `hermes.twitch.tv`). Any future request filter on the `persist:chat` session (`webRequest`, permission or CSP changes) must allow them, or emotes and chat itself break.
- **CSP**: production pages get a `<meta>` Content-Security-Policy from `webpack.csp.ts`, put where the HTML has `<!-- CSP:ui -->` / `<!-- CSP:stream -->`. Scripts are `'self'` only (no inline, no eval); the stream view allows `blob:`/`data:` media for MSE and hls.js caption tracks; the UI's `img-src` allows `https://static-cdn.jtvnw.net` (avatars and Following live previews). Dev builds drop the marker and use Forge's `devContentSecurityPolicy` header (which carries the same `img-src`). The smoke test checks both pages carry it. A page that needs a new source (an image host, a font) needs it added to the policy.

### UI primitives (`src/renderer/components/ui/`)

Use these for new UI instead of new inline button/dialog styles; import from `'./ui'` (or `'../ui'`).
- `tokens.ts`: colours (`color.bg`, `surface`, `border`, `textPrimary`/`Secondary`/`Tertiary`/`Muted`, `accent`, `danger`, `warning`, …), `space`, `radius`, `fontSize`, `fontMono`, and `zIndex` (top bar 100, popover 200, Settings drawer 300, edit mode 400, Add streams 450, Help 600, installing update 700). Take values from here rather than new hex codes.
- `Button` (`variant` primary / secondary / quiet / danger, `size` sm / md; disabled is dimmed). `style` is for layout; the Twitch login buttons are the one colour override.
- `IconButton` (icon only; `label` required; `variant` ghost / solid, `tone`, `size` sm 26 px / md 32 px).
- `Modal` + `ModalBody`: backdrop, centred box `min(width, calc(100vw - 32px))` with a max height, title + close button, `role="dialog"` labelled by the title. Esc is **not** handled by `Modal`: App's window keydown handler decides which layer closes (Add streams over edit mode, Help over everything); `onEscape` exists only for a dialog App does not know about. `closeOnBackdrop={false}` for edit mode. Tests check sizes with `modalBoxStyle(...)` (jsdom drops `min()`).
- `SectionTitle` (11 px uppercase muted), `Hint` (the one muted hint grey, 12 px), `Switch`, `Segmented`.
- The Settings drawer and the stream-tile overlay controls are not modals / primitives: the drawer uses `IconButton`, `Button`, `SectionTitle`, `Hint`, `Switch`, `Segmented` inside its own layout; tile controls keep their over-video look.

### Accessibility

- Every icon-only button gets `aria-label` and `title`, both from `t()` (`a11y_*` keys): use `IconButton` (its `label` sets both). Its colours come from the `ssg-quiet-btn` / `ssg-solid-btn` classes in `src/index.html` (`tone="danger"` adds `ssg-quiet-remove`, red on hover/focus; `tone="accent"` adds `ssg-quiet-accent`), not inline styles, so `:hover` can win. Toggles are real `<button>`s: `Switch` (`role="switch"` + `aria-checked`) for on/off, `Segmented` (`aria-pressed`) for one-of-several.
- Tiles are focusable (`tabIndex=0`, `data-slot-index`); `actions/tiles.ts` has `makeMain` / `focusedTile`. Keys in `App.tsx` (not while typing, with a dialog open or with Ctrl/Cmd/Alt): 1–9 / 0 pick a tile, arrows move focus (`layout/tile-navigation.ts`), Enter makes the focused tile main (on an empty tile: opens Add stream). These act on the focused tile, else main: M mute, R refresh, P pause/resume, Q open the quality picker (focus moves into it), + / − volume, hold Z quick look (like right-hold; key-up or window blur ends it). Hold S (`e.code === 'KeyS'`, so any layout; not with Shift) plays one tile alone: the focused tile, else the hovered one, else main (`installWallKeys` in `actions/wall-keys.ts`, mounted by App with the same guards as App's keys, `tileKeysBlocked`). The solo lives in `gestureStore.soloSlot`, never in `audioStore`: `playerMuted(i)` (`actions/audio.ts`) is what players get while it is held, mute changes meanwhile are stored but only heard on release, and key-up / blur re-sends the audio store's state (`endSolo`), so nothing temporary is saved. `swapTiles` moves the solo with its stream. A opens Add streams for the focused empty tile, else the first empty one (with none, for no tile: the panel offers more tiles); it calls `preventDefault()` so its "a" does not land in the panel's autofocused Channel field (any new shortcut that moves focus into a text field must do the same). C toggles chat; in the equal grid it first makes a tile main (focused, else the one you hear, else the first playing). List new shortcuts in `HelpOverlay`.
- Secondary tiles carry a native `title` naming their mouse gestures (click, right-hold, middle-click, drag); it appears only after the pointer rests, so it adds nothing over the video otherwise.
- Keyboard focus shows hover-only controls; mouse focus must not (check `:focus-visible`), so a click never leaves controls over the video. Focus ring styles live in `src/index.html`.

## ESLint

- `argsIgnorePattern: '^_'` is configured — prefix unused params with `_` (e.g. `_key`, `_e`).
- `window.electronAPI` is typed as `any` with eslint-disable — remove explicit `: any` from `.then()` callbacks and event handlers; let TypeScript infer implicitly from the `any` source.
- hls.js: import only `Hls` as default plus types; access `Events`/`isSupported` via `Hls.Events` / `Hls.isSupported()`. The package's `.mjs` exports them but webpack here resolves the CJS `main`, where named imports come through as `undefined` at runtime (silent failure). Keep `// eslint-disable-next-line import/no-named-as-default` on the `import Hls`  line and `// eslint-disable-next-line import/no-named-as-default-member` on the `const Events = Hls.Events;` and `const isSupported = () => Hls.isSupported();` lines.
- `ElectronStore<StoredData>` — no `as any` needed in `.set()` calls; all our types satisfy `StoredData[key]` directly.

## Build quirks (Electron 45 / Forge 8)

- webpack >= 5.114's built-in JS minifier breaks react-dom (packaged UI renders nothing, no error). `webpack.minimizer.ts` pins terser for every bundle; CI's packaged smoke test catches this class of bug (`npm run package && npm run smoke-test` locally).
- Forge 8 emits the main bundle as `.webpack/main/index.cjs`; `package.json` `main` must point there.
- Sandboxed preloads can only `require('electron')`. Forge still marks `events` as external for preloads, so `webpack.renderer.config.ts` has a small `BundleEventsPolyfill` plugin that bundles the npm `events` package instead. Without it the preload fails (blank window, `window.electronAPI` undefined).
- Electron lacks `chrome.permissions`; `src/main/extension-shims.ts` stubs it (on both `chrome` and `browser`) in the chat session's service workers so 7TV >= 1.12 can start. The same shim wraps `scripting.registerContentScripts` so ids already registered (registrations persist in `persist:chat`) are updated instead of rejecting with "Duplicate script ID" on 7TV's next start.

## Type checking

`npm run ts-lint` is `tsc --noEmit` over the whole project (src, tests, and the root `webpack.*.ts` / `forge.config.ts` configs). Jest does not type-check (see Tests), and the webpack dev server's fork-ts-checker output shows the same errors during `npm start`.

## Tests

CI (`.github/workflows/ci.yml`) runs on every PR and push to `main`:
- **Lint, type-check, test**: `npm ci`, `npm run lint`, `npm run ts-lint`, `npm run test:coverage`.
- **Package and launch (Windows)**: `npm run package:win`, then `npm run smoke-test`. The app's `--smoke-test` mode (`src/main/smoke-test.ts`) checks that the UI rendered, the stream player loaded and both pages carry the production CSP, then exits; it skips the updater, Streamlink and 7TV (no network). This catches packaging-only breakage that lint and tests can't see.

## Releasing

`main` only accepts changes through pull requests with passing CI, so:
1. On a branch: `npm version X.Y.Z --no-git-tag-version`, commit, open a PR, merge once CI is green.
2. Tag the merged commit: `git switch main && git pull && git tag vX.Y.Z && git push origin vX.Y.Z`.
3. `.github/workflows/release.yml` checks the tag equals the `package.json` version and is on `main`, runs `npm ci`, lint, types and tests, packages, runs the smoke test, then uploads the installer to a **draft** release.
4. Install the draft's installer and check it. Then click **Publish release** on GitHub: only then does the auto-updater offer it to users (it ignores drafts).

Tests live in `tests/` and use `ts-jest` with `isolatedModules: true` set in `tsconfig.json` (no type-checking during test runs — use `npm run ts-lint` for that). `tests/__mocks__/` provides manual mocks for `electron` and `electron-store`. Tests cover layout algorithms (`tests/layout/`), the main-process modules (`tests/main/`), the renderer stores, actions, `App` and components (`tests/renderer/`), the preload's subscribe/unsubscribe (`tests/preload.test.ts`) and stream-view recovery (`tests/stream-view/`). `tests/__mocks__/window-electron-api.ts` makes every `on*` mock return an unsubscribe `jest.fn()`; a test that overrides one with `mockImplementation` must return one too.

## npm overrides

`package.json` `overrides` force patched transitive versions used at runtime: `adm-zip ^0.6.1` (pulled by `electron-chrome-web-store`, which unpacks 7TV; latest 0.13.0 still asks for `^0.5.16`) and `semver ^7.8.6` (pulled by `electron-updater`; latest 6.8.11 still asks for `~7.7.3`). Drop each one once its parent's range allows the fixed version, and check with `npm audit --omit=dev`.

## External dependency

On macOS and Linux, `streamlink` must be installed and on PATH (`/opt/homebrew/bin` and `/usr/local/bin` are added automatically). On Windows the app downloads a managed copy when none is on PATH (see streamlink quirks). If `streamlink` can't be found, the UI shows a "Streamlink not found" banner and streams don't play.
