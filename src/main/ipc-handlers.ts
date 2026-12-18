import { ipcMain, WebContents, BrowserWindow, shell, app, clipboard } from 'electron';
import * as https from 'https';
import * as fs from 'fs';
import * as path from 'path';
import { IPC } from '../shared/ipc-channels';
import { WebContentsManager } from './webcontents-manager';
import { StreamlinkManager } from './streamlink-manager';
import { SessionStore } from './session-store';
import { TwitchClient } from './twitch-client';
import { ChatManager, ChatUpdateArgs } from './chat-manager';
import { SlotBounds, Quality, Session, Preset } from '../shared/types';

function fetchBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 400) return reject(new Error(`HTTP ${res.statusCode}`));
        resolve(Buffer.concat(chunks));
      });
    }).on('error', reject);
  });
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
) {
  ipcMain.handle(IPC.UPDATE_BOUNDS, (_e, boundsMap: Record<number, SlotBounds>) => {
    wcm.updateAllBounds(boundsMap);
  });

  const streamGeneration = new Map<number, number>();
  // Slots the user paused (SET_PAUSED). Edit mode pauses every view, so leaving it must not
  // resume these. A new start, a removal or a slot-count cut ends the user's pause.
  const userPaused = new Set<number>();

  async function startStream(slotIndex: number, channel: string, quality: Quality, retried = false) {
    const gen = (streamGeneration.get(slotIndex) ?? 0) + 1;
    streamGeneration.set(slotIndex, gen);
    userPaused.delete(slotIndex);

    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    const view = wcm.createView(slotIndex);
    ui.send(IPC.STREAM_STATUS, slotIndex, 'loading');
    try {
      const { lowLatency } = store.getPreferences();
      const url = await slm.getHlsUrl(channel, quality, lowLatency);
      if (streamGeneration.get(slotIndex) !== gen) return;
      const send = () => wcm.sendToView(slotIndex, IPC.PLAYER_LOAD, url);
      if (view.webContents.isLoading()) {
        view.webContents.once('did-finish-load', send);
      } else {
        send();
      }
    } catch (err) {
      if (streamGeneration.get(slotIndex) !== gen) return;
      const msg = (err as Error).message;
      if (msg === 'UNAUTHORIZED' && !retried) {
        console.warn(`[stream:${slotIndex}] unauthorized — refreshing token and retrying`);
        const newToken = await twitch.validateAndRefresh();
        if (streamGeneration.get(slotIndex) !== gen) return;
        slm.setToken(newToken);
        if (newToken) {
          ui.send(IPC.TOKEN_REFRESHED);
          return startStream(slotIndex, channel, quality, true);
        }
        ui.send(IPC.STREAM_STATUS, slotIndex, 'error');
      } else if (msg === 'STREAM_OFFLINE') {
        console.warn(`[stream:${slotIndex}] ${channel} is offline`);
        ui.send(IPC.STREAM_STATUS, slotIndex, 'offline');
      } else if (msg === 'NETWORK_ERROR') {
        console.warn(`[stream:${slotIndex}] network error for ${channel}`);
        ui.send(IPC.STREAM_STATUS, slotIndex, 'network_error');
      } else {
        console.error(`[stream:${slotIndex}] failed to start ${channel}:`, err);
        ui.send(IPC.STREAM_STATUS, slotIndex, 'error');
      }
    }
  }

  ipcMain.handle(IPC.ADD_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.REMOVE_STREAM, (_e, slotIndex: number) => {
    streamGeneration.set(slotIndex, (streamGeneration.get(slotIndex) ?? 0) + 1);
    userPaused.delete(slotIndex);
    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    ui.send(IPC.STREAM_STATUS, slotIndex, 'empty');
  });

  ipcMain.handle(IPC.REFRESH_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.SET_QUALITY, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.SET_MUTE, (_e, slotIndex: number, muted: boolean) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_MUTE, muted);
  });

  ipcMain.handle(IPC.SET_VOLUME, (_e, slotIndex: number, volume: number) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_VOLUME, volume);
  });

  ipcMain.handle(IPC.SET_PAUSED, (_e, slotIndex: number, paused: boolean) => {
    if (paused) userPaused.add(slotIndex);
    else userPaused.delete(slotIndex);
    wcm.sendToView(slotIndex, paused ? IPC.PLAYER_PAUSE : IPC.PLAYER_RESUME);
  });

  ipcMain.handle(IPC.MAGNIFY_SLOT, (_e, slotIndex: number, bounds: SlotBounds) => {
    wcm.magnify(slotIndex, bounds);
  });

  ipcMain.handle(IPC.DEMAGNIFY_SLOT, (_e, slotIndex: number) => {
    wcm.demagnify(slotIndex);
  });

  ipcMain.handle(IPC.SWAP_STREAMS, (_e, boundsMap: Record<number, SlotBounds>) => {
    wcm.updateAllBounds(boundsMap);
  });

  ipcMain.handle(IPC.ENTER_EDIT_MODE, () => wcm.pauseAll());
  ipcMain.handle(IPC.EXIT_EDIT_MODE, () => wcm.resumeAll(userPaused));

  ipcMain.handle(IPC.SET_SLOT_COUNT, (_e, boundsMap: Record<number, SlotBounds>, removedSlots: number[]) => {
    for (const idx of removedSlots) {
      streamGeneration.set(idx, (streamGeneration.get(idx) ?? 0) + 1);
      userPaused.delete(idx);
      slm.killSlot(idx);
      wcm.destroyView(idx);
    }
    wcm.updateAllBounds(boundsMap);
  });

  ipcMain.handle(IPC.SET_DEFAULT_QUALITY, (_e, q: Quality) => store.setDefaultQuality(q));
  ipcMain.handle(IPC.SET_AUDIO_MODE, (_e, mode: 'multi' | 'single') => store.setAudioMode(mode));
  ipcMain.handle(IPC.SET_LOW_LATENCY, (_e, enabled: boolean) => store.setLowLatency(enabled));
  ipcMain.handle(IPC.SET_STREAM_QUALITY, (_e, channel: string, quality: Quality) => store.setStreamQuality(channel, quality));
  ipcMain.handle(IPC.CLEAR_STREAM_QUALITIES, () => store.clearStreamQualities());
  ipcMain.handle(IPC.SET_SAVE_PAUSE_STATE, (_e, enabled: boolean) => store.setSavePauseState(enabled));
  ipcMain.handle(IPC.SET_SAVE_QUALITY_STATE, (_e, enabled: boolean) => store.setSaveQualityState(enabled));
  ipcMain.handle(IPC.SET_CHAT_PANEL_OPEN, (_e, v: boolean) => store.setChatPanelOpen(v));
  ipcMain.handle(IPC.SET_LOCALE, (_e, locale: 'en' | 'ru') => store.setLocale(locale));
  ipcMain.handle(IPC.GET_AVAILABLE_QUALITIES, (_e, channel: string) => slm.listQualities(channel));
  ipcMain.handle(IPC.GET_STREAM_INFO, (_e, channel: string) => twitch.getStreamInfo(channel));

  ipcMain.handle(IPC.SAVE_SESSION, (_e, session: Session) => store.saveLastSession(session));
  ipcMain.handle(IPC.LOAD_SESSION, () => store.getLastSession());
  ipcMain.handle(IPC.SAVE_PRESET, (_e, preset: Preset) => store.savePreset(preset));
  ipcMain.handle(IPC.LOAD_PRESET, (_e, name: string) => store.loadPreset(name));
  ipcMain.handle(IPC.DELETE_PRESET, (_e, name: string) => store.deletePreset(name));

  ipcMain.handle(IPC.SET_STATS_ENABLED, (_e, slotIndex: number, enabled: boolean) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_STATS_TOGGLE, enabled);
  });

  ipcMain.on(IPC.PLAYER_DELAY_REPORT, (event, delay: number) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) ui.send(IPC.STREAM_DELAY, slotIndex, delay);
  });

  ipcMain.on(IPC.PLAYER_STATS_REPORT, (event, stats: { width: number; height: number; bufferLength: number; bandwidth: number }) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) ui.send(IPC.STREAM_STATS, slotIndex, stats);
  });

  ipcMain.on(IPC.PLAYER_STATUS_REPORT, (event, status: string) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) ui.send(IPC.STREAM_STATUS, slotIndex, status);
  });

  ipcMain.handle(IPC.AUTH_GET, () => store.getAuth());
  ipcMain.handle(IPC.AUTH_LOGIN, () => twitch.startLoginFlow());
  ipcMain.handle(IPC.AUTH_LOGIN_CANCEL, () => twitch.cancelLogin());
  ipcMain.handle(IPC.AUTH_LOGOUT, () => {
    // Also stops the token check and drops any refresh or login still in flight.
    twitch.logout();
    store.setAuth(null);
    slm.setToken('');
    ui.send(IPC.AUTH_CHANGED, null);
  });
  ipcMain.handle(IPC.GET_FOLLOWING, () => twitch.getFollowingAll());

  ipcMain.handle(IPC.PLAYER_FETCH_HLS, async (_event, url: string) => {
    return fetchBuffer(url);
  });

  ipcMain.handle(IPC.OPEN_EXTERNAL, (_e, url: string) => shell.openExternal(url));
  ipcMain.handle(IPC.CLIPBOARD_WRITE, (_e, text: string) => clipboard.writeText(text));
  ipcMain.handle(IPC.CHAT_UPDATE, (_e, args: ChatUpdateArgs) => chat.update(args));
  ipcMain.handle(IPC.SET_MODAL_OPEN, (_e, open: boolean) => chat.setModalOpen(open));

  ipcMain.handle(IPC.SET_ALWAYS_ON_TOP, (_e, value: boolean) => {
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
