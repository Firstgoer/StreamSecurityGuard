# Streamlink Resolution, Health Checks & Update Notifications — Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ensure streamlink is always available (portable download on Windows, PATH check on macOS/Linux) and notify the user in a topbar banner when the app or streamlink has an update.

**Architecture:** Two new main-process modules (`streamlink-resolver.ts`, `update-checker.ts`) push status to the renderer via new IPC channels. A new `TopBar.tsx` component renders banners above the stream grid. `computeLayout` gains a `topOffset` parameter so WebContentsViews shift down when the topbar is visible.

**Tech Stack:** Electron (main process), React + Zustand (renderer), Node.js `https` module for GitHub API + binary download, `adm-zip` or Node's built-in `zlib`+`tar` for extraction (streamlink Windows release is a zip).

---

## 1. Streamlink Resolver (`src/main/streamlink-resolver.ts`)

Resolves which streamlink binary to use and pushes availability status to the renderer.

### macOS / Linux

1. Run `streamlink --version` using the extended PATH already defined in `StreamlinkManager` (`/opt/homebrew/bin:/usr/local/bin` appended).
2. If it succeeds → parse the version string, push `{ available: true, version }`, return `'streamlink'`.
3. If it fails → push `{ available: false }`, return `null`. App still starts; streams fail with a clear "Streamlink not found" banner. No automatic install on Unix.

### Windows

1. Try `streamlink --version` on PATH first. If found → same as macOS success path.
2. If not on PATH, check `{userData}/streamlink/streamlink.exe`.
   - If exists → run `--version` to confirm it works, push `{ available: true, version }`, return the full path.
3. If not cached → download from GitHub:
   - Fetch `https://api.github.com/repos/streamlink/streamlink/releases/latest`.
   - Find the asset whose name matches `streamlink-windows-x86_64-*.zip` (portable build).
   - Stream-download to `{userData}/streamlink/streamlink.zip`, pushing `{ downloading: true, progress }` as bytes arrive.
   - Extract `streamlink.exe` (and its sibling DLLs) into `{userData}/streamlink/`.
   - Delete the zip. Push `{ available: true, version }`. Return the exe path.
   - On any download/extract failure → push `{ available: false }`.

### StreamlinkManager change

- Constructor accepts `binaryPath: string` (default `'streamlink'`).
- All `execFile('streamlink', ...)` calls replaced with `execFile(this.binary, ...)`.
- No other logic changes.

---

## 2. Update Checker (`src/main/update-checker.ts`)

Polls GitHub releases API for both the app and streamlink. Runs at startup and every 4 hours.

### Inputs

- `appVersion: string` — from `app.getVersion()`
- `streamlinkVersion: string | null` — parsed from `streamlink --version` by the resolver

### GitHub endpoints

- App: `https://api.github.com/repos/Firstgoer/StreamSecurityGuard/releases/latest`
- Streamlink: `https://api.github.com/repos/streamlink/streamlink/releases/latest`

### Version comparison

Strip leading `v` from `tag_name`, split on `.`, compare each segment numerically. If `latestVersion > currentVersion` → update available.

### Output

Pushes `UPDATE_AVAILABLE` to renderer:
```ts
{
  app?: { latestVersion: string; releaseUrl: string };
  streamlink?: { latestVersion: string; releaseUrl: string };
}
```
Only includes a key if an update is available for that component.

### Error handling

Network failure, rate limit, or malformed response → silently skip. No error shown to the user. Retry at next scheduled interval.

### Periodic check

`setInterval` of 4 hours (`14_400_000` ms) started after the first check completes successfully.

---

## 3. IPC Channels

New channels added to `src/shared/ipc-channels.ts` (Main → Renderer push):

```ts
STREAMLINK_STATUS:  'streamlink:status',   // { available: boolean, version?: string, downloading?: boolean, progress?: number }
UPDATE_AVAILABLE:   'update:available',    // { app?: UpdateInfo, streamlink?: UpdateInfo }
OPEN_EXTERNAL:      'shell:open-external', // Renderer → Main: open URL in default browser
```

`OPEN_EXTERNAL` is the only new Renderer → Main channel. It calls `shell.openExternal(url)`. The renderer cannot open external URLs directly from the context-isolated preload.

---

## 4. uiStore additions (`src/renderer/store/ui-store.ts`)

```ts
streamlinkStatus: { available: boolean; version?: string; downloading?: boolean; progress?: number } | null;
updateInfo: { app?: UpdateInfo; streamlink?: UpdateInfo } | null;
topBarHeight: number; // 0 when no banners, 36 * activeBannerCount otherwise
dismissedUpdates: { app?: string; streamlink?: string }; // latestVersion strings the user dismissed
```

Setters: `setStreamlinkStatus`, `setUpdateInfo`, `setTopBarHeight`, `dismissUpdate(kind)`.

`topBarHeight` is derived and set by `TopBar.tsx` via a `useEffect` after it calculates how many rows are visible. It is passed to `computeLayout` in `App.tsx`.

---

## 5. TopBar Component (`src/renderer/components/TopBar.tsx`)

A fixed-height strip rendered at the top of the UI shell, above the stream grid.

### Banner rows (priority order, top to bottom)

| Condition | Content | Color | Dismissible |
|-----------|---------|-------|-------------|
| `!streamlinkStatus?.available && !streamlinkStatus?.downloading` | "Streamlink not found — streams will not play" | Red `#dc2626` | No |
| `streamlinkStatus?.downloading` | "Downloading streamlink… {progress}%" | Blue `#2563eb` | No |
| `updateInfo?.app && !dismissed` | "App update available: v{ver} — View release ↗" | Amber `#d97706` | Yes |
| `updateInfo?.streamlink && !dismissed` | "Streamlink update available: v{ver} — View release ↗" | Amber `#d97706` | Yes |

Each row is 36px tall. The component measures its rendered height and calls `uiStore.getState().setTopBarHeight(h)`.

"View release ↗" calls `window.electronAPI.openExternal(releaseUrl)`. The × dismiss button calls `uiStore.getState().dismissUpdate('app' | 'streamlink')`.

Dismissed state resets on next app launch (not persisted) — the banner returns if the same version is still the latest.

---

## 6. Layout adjustment (`src/renderer/layout/compute-layout.ts`)

Add `topOffset: number` (default `0`) to the `LayoutInput` type. All computed slot `y` values are shifted by `+topOffset`. The `windowHeight` passed to layout algorithms is reduced by `topOffset` so slots fill the remaining space correctly.

`App.tsx` reads `topBarHeight` from `uiStore` and passes it as `topOffset` to `computeLayout`. When `topBarHeight` changes, `App.tsx` re-calls `updateBounds` so WebContentsViews reposition.

---

## 7. main.ts wiring

After `SessionStore` and before `registerIpcHandlers`:

```ts
const resolver = new StreamlinkResolver(app.getPath('userData'), uiShell.webContents);
const binaryPath = await resolver.resolve(); // pushes STREAMLINK_STATUS, returns path or 'streamlink'
const slm = new StreamlinkManager(binaryPath ?? 'streamlink');

const checker = new UpdateChecker(app.getVersion(), resolver.streamlinkVersion, uiShell.webContents);
checker.start(); // first check + starts 4h interval
```

`resolver.resolve()` is awaited before the window is shown so the first status push arrives before the UI renders. The window `.show()` call moves to after `resolve()` completes.

---

## 8. New files summary

| File | Role |
|------|------|
| `src/main/streamlink-resolver.ts` | Binary detection + Windows download/cache |
| `src/main/update-checker.ts` | GitHub releases polling for app + streamlink |
| `src/renderer/components/TopBar.tsx` | Banner rows for status + updates |

### Modified files

| File | Change |
|------|--------|
| `src/main/streamlink-manager.ts` | Accept `binaryPath` constructor arg |
| `src/main/ipc-handlers.ts` | Register `OPEN_EXTERNAL` handler |
| `src/shared/ipc-channels.ts` | Add 3 new channel strings |
| `src/preload.ts` | Expose `openExternal` on `electronAPI` |
| `src/renderer/store/ui-store.ts` | Add `streamlinkStatus`, `updateInfo`, `topBarHeight`, `dismissedUpdates` |
| `src/renderer/App.tsx` | Pass `topBarHeight` to `computeLayout`; listen for new IPC pushes |
| `src/renderer/layout/compute-layout.ts` | Add `topOffset` to `LayoutInput`, shift all `y` values |
| `src/main.ts` | Instantiate resolver + checker, await resolution before show |

---

## 9. Testing

- `tests/main/streamlink-resolver.test.ts` — mock `execFile` and `https`: test PATH found, PATH not found + cached binary, PATH not found + download (mock download stream), download failure.
- `tests/main/update-checker.test.ts` — mock `https`: test up to date, app update available, streamlink update available, network failure (silent).
- `tests/renderer/ui-store.test.ts` — extend existing: test `setStreamlinkStatus`, `setUpdateInfo`, `dismissUpdate`.
- `tests/layout/compute-layout.test.ts` — extend existing: verify `topOffset` shifts all slot `y` values correctly.
