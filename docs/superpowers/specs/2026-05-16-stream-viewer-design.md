# StreamSecurityGuard — Multi-Stream Viewer Design Spec
**Date:** 2026-05-16  
**Status:** Approved

---

## 1. Overview

A cross-platform desktop application for watching up to 20 simultaneous Twitch streams. Built with Electron + React + TypeScript. Uses streamlink (or direct Twitch HLS API) to obtain stream URLs — no iframes or embeds. Twitch OAuth login required. Key design constraint: **seamless stream swap** — switching a secondary stream to the main slot must be instantaneous with no quality change or rebuffering.

---

## 2. Architecture

**Stack:** Electron + React + TypeScript  
**Approach:** WebContentsView per stream (Electron Approach 2)

### Process layers

```
Main Process (Node.js)
├── WebContentsView Manager   — create, destroy, position, resize views
├── Streamlink Manager        — spawn/kill one streamlink subprocess per stream; extract HLS URL
├── Twitch API Client         — OAuth token management, following list, live status polling
└── Session Store             — persist presets and preferences to disk via electron-store

UI Shell (BrowserWindow — React renderer)
├── Layout engine             — computes slot positions/sizes, emits layout to main process
├── Stream slot overlays      — channel name, audio indicator, MAIN badge (rendered on top of views)
├── Top bar                   — audio source indicator, chat toggle, settings gear
├── Chat panel                — Twitch IRC chat for main stream, collapsible
├── Edit mode UI              — slot count configurator, remove controls
└── Settings panel            — stream management, session save/load, Twitch account

Stream Views (WebContentsView ×N — each is an isolated renderer process)
└── Single <video> + hls.js   — plays the HLS URL sent by main process via IPC
```

### Key IPC flows

| Event | Flow |
|---|---|
| Swap streams | UI → main → `setBounds()` on two WebContentsViews → instant, no stream restart |
| Add stream | UI → main → spawn streamlink → get HLS URL → send to target WebContentsView → hls.js loads |
| Right-click audio | UI → main → send `unmute` to target WebContentsView → send `mute` to all others |
| Enter edit mode | UI → main → pause all WebContentsViews (stop video playback) |
| Exit edit mode | UI → main → resume all WebContentsViews |
| Double-click (fullscreen) | UI → main → expand target WebContentsView to cover full window → overlay close button |

---

## 3. Stream Playback

- **Source:** streamlink subprocess per active stream, invoked as `streamlink --stream-url twitch.tv/<channel> best`. Returns the HLS `.m3u8` URL.
- **Player:** hls.js inside each WebContentsView's `<video>` element.
- **Quality:** Each stream opens at the default quality (configurable in settings, default: `best`). Per-stream overrides can be set via the Quality button in the stream overlay. No adaptive quality switching mid-playback — seamless swap requires all streams to already be at their target quality. Quality changes restart that stream's subprocess.
- **Swap mechanics:** A swap is a pure layout operation — main process calls `setBounds()` to resize/reposition two WebContentsViews. The streams do not restart. Sub-frame latency.
- **Live-edge delay:** Each WebContentsView samples `hls.liveSyncPosition - video.currentTime` every 2 seconds and sends the value to the UI shell via IPC. Displayed as `· Ns` next to the channel name (rounded to nearest second). This is viewer-side delay from the live edge — not end-to-end latency. Values above ~30s typically indicate the stream has fallen behind and may benefit from a refresh.
- **Stream lifecycle:**
  1. Slot assigned a channel → main spawns streamlink → HLS URL returned → sent to WebContentsView via IPC → hls.js starts playback
  2. Slot removed (edit mode) → main kills streamlink process → destroys WebContentsView
  3. Stream goes offline → hls.js error event → WebContentsView shows offline state → streamlink process killed

---

## 4. Layout System

### Modes

**With main stream selected** — one dominant stream + L-shape or bottom-row secondaries  
**No main selected** — equal grid, all streams same size, centered last row for non-rectangular counts

### Breakpoints (with main)

| Stream count | Layout | Cell size on 1920×1080 |
|---|---|---|
| 1 | Fullscreen | 1920×1080 |
| 2 | Main left (75%) + 1 secondary right | Main 16:9 letterboxed, secondary 16:9 |
| 3–6 | Main top + bottom row (N−1 cells) | Secondary cells = (1920/(N−1)) × (1920/(N−1))×(9/16); main has thin pillar bars |
| 7–8 | L-shape: main + 3 right + 3 bottom (±corner for 8) | c = 1920/4 = 480px → cells 480×270 |
| 9–10 | L-shape: main + 4 right + 4 bottom (±corner for 10) | c = 1920/5 = 384px → cells 384×216 |
| 11–18 | L-shape: main + N right + N bottom (±corner) | c adapts per count |
| 19–20 | L-shape: main + 9 right + 9 bottom + corner | c = 192px → cells 192×108 |

**L-shape geometry:** right panel width = bottom bar cell height = `c`. All cells are `c × c×(9/16)` (16:9). Main stream is `(W−c) × (H−c×9/16)` which is always exactly 16:9 on a 16:9 screen. Zero dead space.

**Corner cell:** empty (controls/count display) when secondary count is even; becomes a stream slot when secondary count is odd (to reach 19 secondary = 20 total).

**Cell size adaptation:** When stream count changes, the cell size `c` recalculates to best fill the L-shape. More streams → smaller cells (main gains slight width). Fewer streams → larger cells.

### Breakpoints (no main — equal grid)

| Stream count | Grid |
|---|---|
| 1 | Fullscreen |
| 2 | 1×2 (side by side) |
| 3 | 1×3 |
| 4 | 2×2 |
| 5 | 3+2 rows (last row centered) |
| 6 | 3×2 |
| 7 | 4+3 rows (last row centered) |
| 8 | 4×2 |
| 9 | 3×3 |
| 10 | 4+3+3 rows (last row centered) |
| 11 | 4+4+3 rows (last row centered) |
| 12 | 4×3 |
| 15 | 5×3 |
| 16 | 4×4 |
| 20 | 5×4 |
| other | closest rectangle, last row centered |

---

## 5. Stream Interactions

| Action | Result |
|---|---|
| Single click on secondary stream | Swap: clicked stream → main slot; previous main → clicked stream's old slot. Instantaneous. |
| Double-click on main stream | Deselect main: layout transitions to equal grid, all streams same size. |
| Double-click on secondary stream | Fullscreen overlay: that stream expands to cover the full window. All others keep playing beneath. Press Esc or click ✕ to return. |
| Right-click on any stream | Toggle mute/unmute (Mode A — multi-source); pin audio to that stream (Mode B — single source). |
| Click any stream (when no main assigned) | That stream becomes the main. Layout transitions to "with main" breakpoint. |
| Always (main stream) | Channel name + live-edge delay shown bottom-left at all times (e.g. `channelname · 8s`). |
| Always (secondary stream) | Channel name shown bottom-left at all times (semi-transparent label). 🔊 icon shown bottom-right when stream is unmuted (Mode A). |
| Hover on main stream | Additional controls appear: 🔊 Audio button, 💬 Chat button, ↺ Refresh button, Quality button, MAIN badge (top-left). |
| Hover on secondary stream | Additional controls appear: ↺ Refresh button, Quality button. Live-edge delay shown next to channel name (e.g. `channelname · 8s`). |

### Stream overlay controls

| Control | Location | Behaviour |
|---|---|---|
| **Audio** (🔊) | Main hover only | Pins audio to this stream (same as right-click). Lit when this stream is the audio source. |
| **Chat** (💬) | Main hover only | Toggles chat panel for main stream. |
| **Refresh** (↺) | All streams | Kills the streamlink subprocess and restarts it for this slot. Useful when a stream freezes or falls behind. Playback resumes as soon as hls.js reconnects. |
| **Quality** | All streams | Opens a small popover listing available qualities for that stream (fetched from streamlink: `best`, `1080p60`, `720p60`, `720p`, `480p`, `360p`, `worst`). Selecting one restarts that stream's subprocess at the chosen quality. Per-stream override — does not affect the default quality setting. |

---

## 6. Audio

Two modes, selectable in Settings:

### Mode A — Multi-source (default)
- Main stream is unmuted by default. All secondary streams start muted.
- Right-click any secondary stream to toggle its mute/unmute independently. Multiple streams can play audio simultaneously.
- A 🔊 icon appears on the overlay of any secondary stream that is currently unmuted. No icon shown while muted (muted is the default state).
- The top bar audio indicator is not shown in this mode.
- Mute state is per-slot — swapping streams carries the slot's mute state; the incoming stream inherits the slot's current mute setting.

### Mode B — Single source
- Exactly one stream plays audio at all times.
- Audio follows the main slot — swapping streams swaps audio automatically.
- Right-click any stream (or click the 🔊 button on main hover overlay) to pin audio to that stream regardless of slot position.
- Top bar shows `🔊 channelname` to indicate the active audio source.
- Switching audio source mutes the previous source and unmutes the new one atomically.

**Implementation:** Each WebContentsView's `<video>` element is muted/unmuted via IPC from main process. Mode is stored in preferences and applied on launch.

---

## 7. Chat

- Off by default.
- Toggled via Chat button on main stream hover overlay, or Chat button in top bar.
- Shows Twitch IRC chat for whichever stream is in the main slot.
- Rendered as a collapsible side panel to the right of the stream grid.
- When chat is open, the stream grid shrinks horizontally to accommodate it (chat panel fixed width: 320px).
- Chat panel follows main slot: swapping streams updates the chat to the new main stream.

---

## 8. Edit Mode

Accessed from the settings gear (⚙) in the top bar, which opens the settings panel. Edit mode is entered from within the settings panel via an "Edit Streams" button. **All streams stop playing when edit mode is entered.** Streams resume when "Done" is pressed, which closes edit mode and returns to normal viewing.

**Edit mode capabilities:**
- **Slot count:** +/− configurator (1–20). Changing the count recalculates grid geometry immediately.
- **Remove stream:** Red ✕ badge on each active slot. Clicking removes the stream and kills its subprocess.
- **Add stream:** Empty slots show a + affordance. Clicking opens the add-stream panel (type channel name or browse following list).
- **Reorder:** Drag-and-drop to swap slot positions (streams are stopped so no visual flickering).
- **Corner count indicator:** Shows `N active / M configured` during edit mode.

Streams that are stopped in edit mode are shown with a ⏸ icon and their channel name. No live video during edit.

---

## 9. Stream Management (Settings Panel)

Accessed via ⚙ in top bar. Rare action — expected roughly every 20+ days per session.

### Add stream
1. Type a Twitch channel name directly, or
2. Browse following list (fetched from Twitch API using OAuth token — shows live channels first).

### Sessions / Presets
- Save current stream lineup as a named preset (e.g. "Morning lineup", "Tournament").
- Load a preset: stops all current streams, starts the saved set.
- Delete preset.
- Presets persist to disk via `electron-store`.

### Quality
- **Default quality:** dropdown selecting the streamlink quality used when opening any new stream. Options: `best`, `1080p60`, `720p60`, `720p`, `480p`, `360p`, `worst`. Default: `best`.
- Per-stream quality overrides (set via the stream overlay Quality button) take precedence over this default for their slot.
- Changing the default does not affect currently playing streams — applies to the next stream opened.

### Audio mode
- **Single source / Multi-source** toggle. Default: Single source.
- See Section 6 for full behaviour of each mode.

### Account
- Twitch OAuth login/logout.
- Displays logged-in username and avatar.

---

## 10. Twitch Integration

- **Auth:** Twitch OAuth 2.0 Authorization Code + PKCE flow (no client secret required — correct approach for desktop apps; implicit grant is deprecated by Twitch). Flow: main process opens the Twitch auth URL in the system browser via `shell.openExternal()`; Twitch redirects to a custom protocol URL (e.g. `streamguard://auth/callback?code=...`) registered with the OS via `app.setAsDefaultProtocolClient()`; Electron intercepts the redirect, exchanges the code for a token using PKCE, and stores it via `electron-store` (encrypted). Token refreshed using the refresh token on expiry.
- **Following list:** `GET /helix/channels/followed` to get channels the user follows, then `GET /helix/streams` with those channel IDs to filter for live ones. Polled every 60 seconds to detect live status changes.
- **Stream URL:** Retrieved via streamlink subprocess. The OAuth token is written to a temporary config file before each subprocess is spawned and passed via `streamlink --config <tempfile> --stream-url twitch.tv/<channel> <quality>`. The temp config contains `twitch-api-header=Authorization=OAuth <token>`. Using a config file instead of a CLI flag keeps the token out of the process list (`ps aux`). The temp file is deleted immediately after the HLS URL is returned.
- **No iframes or embeds.** Twitch player embed is explicitly prohibited; all playback is via extracted HLS URLs.

---

## 11. Session Persistence

Stored on disk via `electron-store` (JSON, platform-appropriate location):

```json
{
  "auth": { "twitchToken": "...", "username": "..." },
  "lastSession": {
    "slotCount": 15,
    "streams": ["channel1", "channel2", "..."],
    "mainSlot": 0,
    "audioSlot": 0,
    "mutedSlots": []
  },
  "presets": [
    { "name": "Morning", "streams": ["ch1", "ch2"], "slotCount": 4 }
  ],
  "preferences": {
    "chatPanelOpen": false,
    "defaultQuality": "best",
    "audioMode": "multi"
  }
}
```

On launch: if a last session exists, offer to restore it. On quit: auto-save current session.

**First launch (no saved session):** Show 4 empty slots in equal grid layout. Each empty slot displays a `+` affordance prompting the user to add a stream. No streams playing. Twitch login prompt shown in top bar if not authenticated.

---

## 12. Controls Reference

A help overlay (press `?` or click `?` in the top bar) shows all controls. Overlay is a semi-transparent modal over the stream grid.

### Mouse

| Action | Result |
|---|---|
| Single click on secondary stream | Swap to main slot — previous main moves to that stream's old slot |
| Double-click on main stream | Deselect main — layout returns to equal grid |
| Double-click on secondary stream | Fullscreen overlay — stream expands to cover full window; all others keep playing |
| Right-click on any stream | Toggle mute/unmute (Mode A — multi-source); pin audio to that stream (Mode B — single source) |
| Hover on main stream | Show additional controls: 🔊 Audio, 💬 Chat, ↺ Refresh, Quality, MAIN badge (channel name always visible) |
| Hover on secondary stream | Show additional controls: ↺ Refresh, Quality (channel name and unmuted 🔊 icon always visible) |
| Click ↺ Refresh on any stream | Restart streamlink subprocess for that slot |
| Click Quality on any stream | Open quality picker popover for that slot |
| Click 🔊 Audio on main overlay | Toggle mute on main (Mode A) / pin audio to main (Mode B) |
| Click 💬 Chat on main overlay | Toggle chat panel |
| Click ⚙ in top bar | Open settings panel |
| Click ✕ in fullscreen | Exit fullscreen |

### Keyboard

| Key | Action |
|---|---|
| `?` | Toggle this help overlay |
| `Esc` | Close help overlay / exit fullscreen / close settings panel |
| `E` | Enter / exit edit mode |
| `C` | Toggle chat panel |
| `M` | Toggle main stream mute (Mode A — multi-source); switch audio source to main (Mode B — single source) |
| `D` | Deselect main stream — return to equal grid |
| `F` | Toggle fullscreen for main stream (double-click equivalent for main) |
| `R` | Refresh main stream (restart streamlink subprocess) |
| `Q` | Open quality picker for main stream |
| `Space` | Toggle play/pause for main stream |

**Focus model:** keyboard shortcuts targeting a specific slot act on the main stream by default. In fullscreen mode, they act on the fullscreen stream.

---

## 13. Technology Decisions

| Concern | Choice | Reason |
|---|---|---|
| Desktop framework | Electron | WebContentsView API needed for stream isolation |
| UI | React + TypeScript | Component model maps well to slot/overlay architecture |
| HLS playback | hls.js | Works in Chromium renderer without native HLS support |
| Stream URL extraction | streamlink | Handles Twitch auth, CDN selection, quality selection reliably |
| Persistence | electron-store | Simple JSON store with encryption support, cross-platform |
| IPC | Electron contextBridge + ipcMain/ipcRenderer | Standard Electron pattern |
| Twitch API | Twitch Helix REST API | Following list, user info, live status |
