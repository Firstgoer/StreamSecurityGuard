import { ipcMain, WebContents, BrowserWindow, app, clipboard } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC } from '../shared/ipc-channels';
import { WebContentsManager } from './webcontents-manager';
import { StreamlinkManager, playbackUrl } from './streamlink-manager';
import { namedQualities } from '../shared/quality';
import { SessionStore } from './session-store';
import { TwitchClient } from './twitch-client';
import { ChatManager } from './chat-manager';
import { SlotBounds, Quality, MinAutoQuality, MIN_AUTO_QUALITIES, Session, Preset, StreamStats, ChatUpdateArgs, StreamErrorReason, AppInfo, StreamlinkStatus, HlsFetchResult } from '../shared/types';

import { getBuffer } from './http';
import { StreamRecovery } from './stream-recovery';
import { isAllowedHlsUrl, openExternalSafe, EXTERNAL_HOSTS } from './url-policy';
import { toPublicAuth } from '../shared/auth';

/** A resumed stream this far behind live (seconds) is reloaded instead of played from where it stopped. */
export const STALE_RESUME_DELAY_S = 60;

const isSlotIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function swapEntries<T>(map: Map<number, T>, a: number, b: number): void {
  const va = map.get(a);
  const vb = map.get(b);
  map.delete(a);
  map.delete(b);
  if (vb !== undefined) map.set(a, vb);
  if (va !== undefined) map.set(b, va);
}

function swapMembers(set: Set<number>, a: number, b: number): void {
  const hasA = set.delete(a);
  const hasB = set.delete(b);
  if (hasB) set.add(a);
  if (hasA) set.add(b);
}

export function registerIpcHandlers(
  ui: WebContents,
  wcm: WebContentsManager,
  slm: StreamlinkManager,
  store: SessionStore,
  twitch: TwitchClient,
  chat: ChatManager,
  // Restart after a hardware-acceleration change. A normal quit (not app.exit) so the window
  // bounds and the renderer's session are saved first. main.ts swaps in the updater's
  // install-and-restart when an update is already downloaded.
  restartApp: () => void = () => { app.relaunch(); app.quit(); },
  // streamlink's last known status (StreamlinkResolver.status); null while it has reported nothing.
  streamlinkStatus: () => StreamlinkStatus | null = () => null,
  // The app version when this is the first launch after an update (SessionStore.recordRunVersion).
  updatedTo: () => string | null = () => null,
) {
  ipcMain.handle(IPC.UPDATE_BOUNDS, (_e, boundsMap: Record<number, SlotBounds>) => {
    wcm.updateAllBounds(boundsMap);
  });

  const streamGeneration = new Map<number, number>();
  // Slots the user paused (SET_PAUSED). Edit mode pauses every view, so leaving it must not
  // resume these. A new start, a removal or a slot-count cut ends the user's pause.
  const userPaused = new Set<number>();
  // What each slot plays, so a stale resume can restart it (see resumeSlot).
  const slotStreams = new Map<number, { channel: string; quality: Quality }>();
  // Latest delay behind live the player reported, and when/at what delay the slot was paused
  // (by the user or by edit mode). A paused player may stop reporting, so the pause time counts too.
  const lastDelay = new Map<number, number>();
  const pausedAt = new Map<number, { at: number; delay: number }>();
  let editing = false;
  // Background retries for dead tiles (offline / network_error); see stream-recovery.ts.
  // A background check starts quietly: the tile keeps showing "offline" instead of flashing "loading".
  const quietStart = new Set<number>();
  // Slots whose start has not yet sent PLAYER_LOAD (URL still resolving, or the player page still
  // loading). A swap cannot carry such a start along, so it restarts these (see SWAP_STREAMS).
  const starting = new Set<number>();
  // Slots whose player plays Twitch's multivariant playlist: a quality change there is sent to the
  // player (PLAYER_SET_QUALITY) instead of restarting the stream. Dropped by a new start, a removal
  // and any dead status (the player has stopped).
  const masterSlots = new Set<number>();
  const recovery = new StreamRecovery({
    retry: (slotIndex) => {
      const stream = slotStreams.get(slotIndex);
      /* istanbul ignore next -- removing a slot cancels its retry first */
      if (!stream) return;
      quietStart.add(slotIndex);
      void startStream(slotIndex, stream.channel, stream.quality);
    },
    notify: (slotIndex, at) => ui.send(IPC.STREAM_RETRY, slotIndex, at),
    isPaused: (slotIndex) => userPaused.has(slotIndex),
    canRetryNow: () => !editing,
    // A paused slot is checked once a minute: resolve its URL (no playback) to see if it is still live.
    checkLive: async (slotIndex) => {
      const stream = slotStreams.get(slotIndex);
      /* istanbul ignore next -- only slots with a stream are checked, and removal stops the check */
      if (!stream) return null;
      // A result after the slot was resumed, restarted or removed is dropped by StreamRecovery.
      try {
        await slm.resolve(stream.channel, store.getPreferences().lowLatency);
        return true;
      } catch (err) {
        return (err as Error).message === 'STREAM_OFFLINE' ? false : null;
      }
    },
    releasePause: (slotIndex) => {
      userPaused.delete(slotIndex);
      pausedAt.delete(slotIndex);
    },
    markOffline: (slotIndex) => {
      // Drop the frozen, paused player; the offline schedule restarts the slot when it is live.
      wcm.destroyView(slotIndex);
      sendStatus(slotIndex, 'offline');
    },
  });

  /** Every slot status goes through here so recovery sees it. `reason` goes with `error` only. */
  function sendStatus(slotIndex: number, status: string, reason?: StreamErrorReason) {
    if (reason) ui.send(IPC.STREAM_STATUS, slotIndex, status, reason);
    else ui.send(IPC.STREAM_STATUS, slotIndex, status);
    if (status === 'offline' || status === 'network_error' || status === 'error') masterSlots.delete(slotIndex);
    recovery.onStatus(slotIndex, status);
  }

  /** The user (not a background retry) starts, changes or drops the slot's stream. */
  function userStart(slotIndex: number, channel: string, quality: Quality) {
    recovery.cancel(slotIndex);
    return startStream(slotIndex, channel, quality);
  }

  function forgetSlot(slotIndex: number) {
    starting.delete(slotIndex);
    masterSlots.delete(slotIndex);
    recovery.stopPausedCheck(slotIndex);
    userPaused.delete(slotIndex);
    lastDelay.delete(slotIndex);
    pausedAt.delete(slotIndex);
  }

  function markPaused(slotIndex: number) {
    if (!pausedAt.has(slotIndex)) pausedAt.set(slotIndex, { at: Date.now(), delay: lastDelay.get(slotIndex) ?? 0 });
  }

  /**
   * Seconds behind live the slot would be if it resumed where it stopped. 0 for a slot whose
   * player never reported a delay (offline, error, still loading): there is nothing to catch up.
   */
  function behindLive(slotIndex: number): number {
    const last = lastDelay.get(slotIndex);
    if (last === undefined) return 0;
    const p = pausedAt.get(slotIndex);
    return p ? Math.max(last, p.delay + (Date.now() - p.at) / 1000) : last;
  }

  /**
   * Resume a paused slot. A long pause leaves it far behind live, so then the stream is reloaded
   * (the same path as refresh) instead. Returns true when it was reloaded.
   */
  function resumeSlot(slotIndex: number, sendResume: boolean): boolean {
    const stream = slotStreams.get(slotIndex);
    const stale = stream !== undefined && behindLive(slotIndex) > STALE_RESUME_DELAY_S;
    pausedAt.delete(slotIndex);
    if (stream && stale) {
      void startStream(slotIndex, stream.channel, stream.quality);
      return true;
    }
    if (sendResume) wcm.sendToView(slotIndex, IPC.PLAYER_RESUME);
    return false;
  }

  async function startStream(slotIndex: number, channel: string, quality: Quality) {
    const gen = (streamGeneration.get(slotIndex) ?? 0) + 1;
    streamGeneration.set(slotIndex, gen);
    forgetSlot(slotIndex);
    slotStreams.set(slotIndex, { channel, quality });
    starting.add(slotIndex);

    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    const view = wcm.createView(slotIndex);
    if (!quietStart.delete(slotIndex)) ui.send(IPC.STREAM_STATUS, slotIndex, 'loading');
    try {
      const { lowLatency, catchUp = true, minAutoQuality = 'any' } = store.getPreferences();
      const resolved = await slm.resolve(channel, lowLatency, slotIndex);
      if (streamGeneration.get(slotIndex) !== gen) return;
      const { url, master } = playbackUrl(resolved, quality);
      ui.send(IPC.STREAM_META, slotIndex, resolved.meta);
      // With the multivariant playlist the player reports the renditions it found (PLAYER_LEVELS_REPORT).
      if (!master) ui.send(IPC.STREAM_QUALITIES, slotIndex, resolved.qualities);
      const send = () => {
        // A swap, removal or newer start since: this view is no longer the slot's.
        if (streamGeneration.get(slotIndex) !== gen) return;
        starting.delete(slotIndex);
        if (master) masterSlots.add(slotIndex);
        // The player turns these into its hls.js config (stream-view/hls-config.ts) and picks the
        // rendition (stream-view/levels.ts).
        wcm.sendToView(slotIndex, IPC.PLAYER_LOAD, url, { lowLatency, catchUp, minAutoQuality, quality, master });
      };
      if (view.webContents.isLoading()) {
        view.webContents.once('did-finish-load', send);
      } else {
        send();
      }
    } catch (err) {
      const msg = (err as Error).message;
      // A newer start, a removal or a slot-count cut replaced this one (its streamlink run was
      // killed): say nothing, and leave recovery to whatever runs the slot now.
      if (msg === 'CANCELLED' || streamGeneration.get(slotIndex) !== gen) return;
      starting.delete(slotIndex);
      if (msg === 'UNAUTHORIZED') {
        // Our token never goes to streamlink, so a refresh cannot help: an error for this slot only.
        console.warn(`[stream:${slotIndex}] Twitch refused ${channel} (unauthorized)`);
        sendStatus(slotIndex, 'error', 'unauthorized');
      } else if (msg === 'STREAM_OFFLINE') {
        console.warn(`[stream:${slotIndex}] ${channel} is offline`);
        sendStatus(slotIndex, 'offline');
      } else if (msg === 'NETWORK_ERROR') {
        console.warn(`[stream:${slotIndex}] network error for ${channel}`);
        sendStatus(slotIndex, 'network_error');
      } else if (msg === 'NOT_FOUND') {
        console.warn(`[stream:${slotIndex}] no such channel: ${channel}`);
        sendStatus(slotIndex, 'error', 'not_found');
      } else {
        console.error(`[stream:${slotIndex}] failed to start ${channel}:`, err);
        // execFile reports a missing binary as ENOENT.
        const missing = (err as NodeJS.ErrnoException).code === 'ENOENT';
        sendStatus(slotIndex, 'error', missing ? 'streamlink_missing' : 'unknown');
      }
    }
  }

  ipcMain.handle(IPC.ADD_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) => {
    // Add streams > Channel offers the channels added last as quick picks.
    store.addRecentChannel(channel);
    return userStart(slotIndex, channel, quality);
  });
  ipcMain.handle(IPC.RECENT_CHANNELS_GET, () => store.getRecentChannels());

  ipcMain.handle(IPC.REMOVE_STREAM, (_e, slotIndex: number) => {
    streamGeneration.set(slotIndex, (streamGeneration.get(slotIndex) ?? 0) + 1);
    forgetSlot(slotIndex);
    recovery.cancel(slotIndex);
    slotStreams.delete(slotIndex);
    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    ui.send(IPC.STREAM_STATUS, slotIndex, 'empty');
  });

  ipcMain.handle(IPC.REFRESH_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) =>
    userStart(slotIndex, channel, quality));

  // A player on the multivariant playlist switches rendition in place (no restart, no black
  // frame); anything else (single-rendition fallback, dead or still starting tile) restarts.
  ipcMain.handle(IPC.SET_QUALITY, (_e, slotIndex: number, channel: string, quality: Quality) => {
    if (masterSlots.has(slotIndex) && slotStreams.get(slotIndex)?.channel === channel) {
      slotStreams.set(slotIndex, { channel, quality });
      wcm.sendToView(slotIndex, IPC.PLAYER_SET_QUALITY, quality);
      return;
    }
    return userStart(slotIndex, channel, quality);
  });

  // `fade`: ramp the volume over ~100 ms (single mode switching the stream you hear).
  ipcMain.handle(IPC.SET_MUTE, (_e, slotIndex: number, muted: boolean, fade?: boolean) => {
    if (fade === true) wcm.sendToView(slotIndex, IPC.PLAYER_MUTE, muted, true);
    else wcm.sendToView(slotIndex, IPC.PLAYER_MUTE, muted);
  });

  ipcMain.handle(IPC.SET_VOLUME, (_e, slotIndex: number, volume: number) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_VOLUME, volume);
  });

  ipcMain.handle(IPC.SET_PAUSED, (_e, slotIndex: number, paused: boolean) => {
    if (paused) {
      userPaused.add(slotIndex);
      markPaused(slotIndex);
      if (slotStreams.has(slotIndex)) recovery.startPausedCheck(slotIndex);
      wcm.sendToView(slotIndex, IPC.PLAYER_PAUSE);
    } else {
      userPaused.delete(slotIndex);
      recovery.stopPausedCheck(slotIndex);
      resumeSlot(slotIndex, true);
    }
  });

  ipcMain.handle(IPC.MAGNIFY_SLOT, (_e, slotIndex: number, bounds: SlotBounds) => {
    wcm.magnify(slotIndex, bounds);
  });

  ipcMain.handle(IPC.DEMAGNIFY_SLOT, (_e, slotIndex: number) => {
    wcm.demagnify(slotIndex);
  });

  ipcMain.handle(IPC.ENTER_EDIT_MODE, () => {
    editing = true;
    for (const idx of slotStreams.keys()) markPaused(idx);
    wcm.pauseAll();
  });
  ipcMain.handle(IPC.EXIT_EDIT_MODE, () => {
    editing = false;
    // User-paused slots stay paused (and keep their pause time); stale ones reload.
    const skip = new Set(userPaused);
    for (const idx of [...slotStreams.keys()]) {
      if (!userPaused.has(idx) && resumeSlot(idx, false)) skip.add(idx);
    }
    wcm.resumeAll(skip);
  });

  // Edit mode reorder: slots `a` and `b` trade streams. Running players are not restarted: their
  // views, and everything main tracks per slot, move with them. Only a start still under way
  // (no PLAYER_LOAD sent yet) is restarted at its new slot, quietly: the renderer swaps its own
  // stores after this returns, so nothing may be sent for these slots meanwhile.
  ipcMain.handle(IPC.SWAP_STREAMS, (_e, a: number, b: number) => {
    if (!isSlotIndex(a) || !isSlotIndex(b) || a === b) return;
    const restart = [a, b].filter(i => starting.has(i)).map(i => (i === a ? b : a));
    for (const idx of [a, b]) {
      // Ends a start under way here (its result is dropped) and its streamlink run.
      streamGeneration.set(idx, (streamGeneration.get(idx) ?? 0) + 1);
      if (starting.has(idx)) slm.killSlot(idx);
      starting.delete(idx);
    }
    swapEntries(slotStreams, a, b);
    swapEntries(lastDelay, a, b);
    swapEntries(pausedAt, a, b);
    swapMembers(userPaused, a, b);
    swapMembers(quietStart, a, b);
    swapMembers(masterSlots, a, b);
    recovery.swap(a, b);
    wcm.swapViews(a, b);
    for (const idx of restart) {
      const stream = slotStreams.get(idx) as { channel: string; quality: Quality };
      quietStart.add(idx);
      void startStream(idx, stream.channel, stream.quality);
    }
  });

  ipcMain.handle(IPC.SET_SLOT_COUNT, (_e, boundsMap: Record<number, SlotBounds>, removedSlots: number[]) => {
    for (const idx of removedSlots) {
      streamGeneration.set(idx, (streamGeneration.get(idx) ?? 0) + 1);
      forgetSlot(idx);
      recovery.cancel(idx);
      slotStreams.delete(idx);
      slm.killSlot(idx);
      wcm.destroyView(idx);
    }
    wcm.updateAllBounds(boundsMap);
  });

  ipcMain.handle(IPC.SET_DEFAULT_QUALITY, (_e, q: Quality) => store.setDefaultQuality(q));
  ipcMain.handle(IPC.SET_AUDIO_MODE, (_e, mode: 'multi' | 'single') => store.setAudioMode(mode));
  ipcMain.handle(IPC.SET_LOW_LATENCY, (_e, enabled: boolean) => store.setLowLatency(enabled));
  // hls.js reads its catch-up rate on every timeupdate, so playing streams switch right away.
  ipcMain.handle(IPC.SET_CATCH_UP, (_e, enabled: boolean) => {
    store.setCatchUp(enabled);
    wcm.sendToAll(IPC.PLAYER_CATCH_UP, enabled);
  });
  // The players apply a new floor at once (an auto tile below it switches up at the next fragment).
  ipcMain.handle(IPC.SET_MIN_AUTO_QUALITY, (_e, min: unknown) => {
    if (!MIN_AUTO_QUALITIES.includes(min as MinAutoQuality)) return;
    store.setMinAutoQuality(min as MinAutoQuality);
    wcm.sendToAll(IPC.PLAYER_MIN_AUTO_QUALITY, min);
  });
  ipcMain.handle(IPC.SET_STREAM_QUALITY, (_e, channel: string, quality: Quality) => store.setStreamQuality(channel, quality));
  ipcMain.handle(IPC.CLEAR_STREAM_QUALITIES, () => store.clearStreamQualities());
  ipcMain.handle(IPC.SET_CHANNEL_VOLUME, (_e, channel: string, volume: number) => store.setChannelVolume(channel, volume));
  ipcMain.handle(IPC.CLEAR_CHANNEL_VOLUMES, () => store.clearChannelVolumes());
  ipcMain.handle(IPC.SET_SAVE_PAUSE_STATE, (_e, enabled: boolean) => store.setSavePauseState(enabled));
  ipcMain.handle(IPC.SET_SAVE_QUALITY_STATE, (_e, enabled: boolean) => store.setSaveQualityState(enabled));
  ipcMain.handle(IPC.SET_CHAT_PANEL_OPEN, (_e, v: boolean) => store.setChatPanelOpen(v));
  ipcMain.handle(IPC.SET_CHAT_PANEL_WIDTH, (_e, width: number) => store.setChatPanelWidth(width));
  ipcMain.handle(IPC.SET_LOCALE, (_e, locale: 'en' | 'ru') => store.setLocale(locale));
  ipcMain.handle(IPC.GET_STREAM_INFO, (_e, channel: string) => twitch.getStreamInfo(channel));

  ipcMain.handle(IPC.SAVE_SESSION, (_e, session: Session) => store.saveLastSession(session));
  ipcMain.handle(IPC.LOAD_SESSION, () => store.getLastSession());
  ipcMain.handle(IPC.SAVE_PRESET, (_e, preset: Preset) => store.savePreset(preset));
  ipcMain.handle(IPC.DELETE_PRESET, (_e, name: string) => store.deletePreset(name));

  ipcMain.handle(IPC.SET_STATS_ENABLED, (_e, slotIndex: number, enabled: boolean) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_STATS_TOGGLE, enabled);
  });

  ipcMain.on(IPC.PLAYER_DELAY_REPORT, (event, delay: number) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex === null) return;
    lastDelay.set(slotIndex, delay);
    ui.send(IPC.STREAM_DELAY, slotIndex, delay);
  });

  ipcMain.on(IPC.PLAYER_STATS_REPORT, (event, stats: StreamStats) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) ui.send(IPC.STREAM_STATS, slotIndex, stats);
  });

  // The renditions in the multivariant playlist, as the player's hls.js found them.
  ipcMain.on(IPC.PLAYER_LEVELS_REPORT, (event, names: unknown) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex === null || !Array.isArray(names)) return;
    const qualities = namedQualities(names.filter((n): n is string => typeof n === 'string'));
    if (qualities.length > 0) ui.send(IPC.STREAM_QUALITIES, slotIndex, qualities);
  });

  // The rendition the player shows now (multivariant playlists; sent only on change).
  ipcMain.on(IPC.PLAYER_LEVEL_REPORT, (event, name: unknown) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex === null) return;
    ui.send(IPC.STREAM_LEVEL, slotIndex, typeof name === 'string' && name ? name : null);
  });

  // The picture stopped (no new frame for 10 s while playing) or moves again. Shown, never acted on.
  ipcMain.on(IPC.PLAYER_FROZEN_REPORT, (event, frozen: unknown) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) ui.send(IPC.STREAM_FROZEN, slotIndex, frozen === true);
  });

  ipcMain.on(IPC.PLAYER_STATUS_REPORT, (event, status: string) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) sendStatus(slotIndex, status);
  });

  // Settings > About pulls this on mount; the PREFS_INIT / STREAMLINK_STATUS pushes may have
  // been sent before the UI subscribed (or before a renderer reload).
  ipcMain.handle(IPC.APP_INFO_GET, (): AppInfo => ({ appVersion: app.getVersion(), streamlinkStatus: streamlinkStatus(), updatedTo: updatedTo() }));

  // Only the name and avatar: the tokens never leave the main process.
  ipcMain.handle(IPC.AUTH_GET, () => toPublicAuth(store.getAuth()));
  ipcMain.handle(IPC.AUTH_LOGIN, () => twitch.startLoginFlow());
  ipcMain.handle(IPC.AUTH_LOGIN_CANCEL, () => twitch.cancelLogin());
  ipcMain.handle(IPC.AUTH_LOGOUT, () => {
    // Also stops the token check and drops any refresh or login still in flight.
    twitch.logout();
    store.setAuth(null);
    ui.send(IPC.AUTH_CHANGED, null);
  });
  ipcMain.handle(IPC.GET_FOLLOWING, () => twitch.getFollowingAll());

  // In-flight HLS fetches by `<webContents id>:<request id>`, so the player's loader.abort()
  // (PLAYER_ABORT_HLS) destroys the request instead of letting it run on.
  const hlsRequests = new Map<string, AbortController>();

  ipcMain.handle(IPC.PLAYER_FETCH_HLS, async (event, url: string, requestId?: number) => {
    if (!isAllowedHlsUrl(url)) {
      console.warn('[hls] refused fetch outside the Twitch HLS hosts:', String(url).slice(0, 100));
      throw new Error('HLS URL not allowed');
    }
    const key = `${event.sender.id}:${requestId}`;
    const ctrl = new AbortController();
    if (requestId !== undefined) hlsRequests.set(key, ctrl);
    try {
      const sentAt = Date.now();
      let ttfbMs = 0;
      const buf = await getBuffer(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: ctrl.signal,
        onResponse: () => { ttfbMs = Date.now() - sentAt; },
      });
      // getBuffer's Buffer owns its whole ArrayBuffer: send that, so the player hands it to
      // hls.js as is (a Buffer arrives as a Uint8Array, which hls.js copies again). The time to
      // first byte goes with it: hls.js's bandwidth estimate needs it (see the player's IpcLoader).
      const result: HlsFetchResult = { data: buf.buffer as ArrayBuffer, ttfbMs };
      return result;
    } finally {
      if (hlsRequests.get(key) === ctrl) hlsRequests.delete(key);
    }
  });

  ipcMain.on(IPC.PLAYER_ABORT_HLS, (event, requestId: number) => {
    hlsRequests.get(`${event.sender.id}:${requestId}`)?.abort();
  });

  // Only https links to the sites the UI links to (release pages, Twitch device login).
  ipcMain.handle(IPC.OPEN_EXTERNAL, (_e, url: string) => openExternalSafe(url, EXTERNAL_HOSTS));
  ipcMain.handle(IPC.CLIPBOARD_WRITE, (_e, text: string) => clipboard.writeText(text));
  ipcMain.handle(IPC.CHAT_UPDATE, (_e, args: ChatUpdateArgs) => chat.update(args));
  ipcMain.handle(IPC.SET_MODAL_OPEN, (_e, open: boolean) => chat.setModalOpen(open));
  ipcMain.handle(IPC.CHAT_POPOUT, (_e, channel: string) => chat.popOut(channel));
  // What is on, for the taskbar / Alt+Tab (the UI shell's document.title is not the window's).
  ipcMain.handle(IPC.SET_WINDOW_TITLE, (_e, title: string) => {
    if (typeof title !== 'string') return;
    BrowserWindow.fromWebContents(ui)?.setTitle(title.slice(0, 200) || 'StreamSecurityGuard');
  });

  ipcMain.handle(IPC.SET_ALWAYS_ON_TOP, (_e, value: boolean) => {
    store.setAlwaysOnTop(value);
    BrowserWindow.fromWebContents(ui)?.setAlwaysOnTop(value, 'floating');
  });

  ipcMain.handle(IPC.SET_HARDWARE_ACCELERATION, (_e, enabled: boolean) => {
    store.setHardwareAcceleration(enabled);
    fs.writeFileSync(
      path.join(app.getPath('userData'), 'hw-prefs.json'),
      JSON.stringify({ hardwareAcceleration: enabled }),
      'utf8',
    );
  });

  ipcMain.handle(IPC.RESTART_APP, () => restartApp());
}
