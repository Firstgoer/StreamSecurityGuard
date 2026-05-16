import { ipcMain, BrowserWindow } from 'electron';
import { IPC } from '../shared/ipc-channels';
import { WebContentsManager } from './webcontents-manager';
import { StreamlinkManager } from './streamlink-manager';
import { SessionStore } from './session-store';
import { TwitchClient } from './twitch-client';
import { SlotBounds, Quality } from '../shared/types';

export function registerIpcHandlers(
  win: BrowserWindow,
  wcm: WebContentsManager,
  slm: StreamlinkManager,
  store: SessionStore,
  twitch: TwitchClient,
) {
  ipcMain.handle(IPC.UPDATE_BOUNDS, (_e, boundsMap: Record<number, SlotBounds>) => {
    wcm.updateAllBounds(boundsMap);
  });

  async function startStream(slotIndex: number, channel: string, quality: Quality) {
    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    const view = wcm.createView(slotIndex);
    win.webContents.send(IPC.STREAM_STATUS, slotIndex, 'loading');
    try {
      const auth = store.getAuth();
      const token = auth?.twitchToken ?? '';
      const url = await slm.getHlsUrl(channel, quality, token);
      const send = () => wcm.sendToView(slotIndex, IPC.PLAYER_LOAD, url);
      if (view.webContents.isLoading()) {
        view.webContents.once('did-finish-load', send);
      } else {
        send();
      }
    } catch {
      win.webContents.send(IPC.STREAM_STATUS, slotIndex, 'error');
    }
  }

  ipcMain.handle(IPC.ADD_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.REMOVE_STREAM, (_e, slotIndex: number) => {
    slm.killSlot(slotIndex);
    wcm.destroyView(slotIndex);
    win.webContents.send(IPC.STREAM_STATUS, slotIndex, 'empty');
  });

  ipcMain.handle(IPC.REFRESH_STREAM, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.SET_QUALITY, (_e, slotIndex: number, channel: string, quality: Quality) =>
    startStream(slotIndex, channel, quality));

  ipcMain.handle(IPC.SET_MUTE, (_e, slotIndex: number, muted: boolean) => {
    wcm.sendToView(slotIndex, IPC.PLAYER_MUTE, muted);
  });

  ipcMain.handle(IPC.SWAP_STREAMS, (_e, boundsMap: Record<number, SlotBounds>) => {
    wcm.updateAllBounds(boundsMap);
  });

  ipcMain.handle(IPC.ENTER_EDIT_MODE, () => wcm.pauseAll());
  ipcMain.handle(IPC.EXIT_EDIT_MODE, () => wcm.resumeAll());

  ipcMain.handle(IPC.SET_SLOT_COUNT, (_e, boundsMap: Record<number, SlotBounds>, removedSlots: number[]) => {
    for (const idx of removedSlots) {
      slm.killSlot(idx);
      wcm.destroyView(idx);
    }
    wcm.updateAllBounds(boundsMap);
  });

  ipcMain.handle(IPC.SET_DEFAULT_QUALITY, (_e, q: Quality) => store.setDefaultQuality(q));
  ipcMain.handle(IPC.SET_AUDIO_MODE, (_e, mode: 'multi' | 'single') => store.setAudioMode(mode));

  ipcMain.handle(IPC.SAVE_SESSION, (_e, session) => store.saveLastSession(session));
  ipcMain.handle(IPC.LOAD_SESSION, () => store.getLastSession());
  ipcMain.handle(IPC.SAVE_PRESET, (_e, preset) => store.savePreset(preset));
  ipcMain.handle(IPC.LOAD_PRESET, (_e, name: string) => store.loadPreset(name));
  ipcMain.handle(IPC.DELETE_PRESET, (_e, name: string) => store.deletePreset(name));

  ipcMain.on(IPC.PLAYER_DELAY_REPORT, (event, delay: number) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) win.webContents.send(IPC.STREAM_DELAY, slotIndex, delay);
  });

  ipcMain.on(IPC.PLAYER_STATUS_REPORT, (event, status: string) => {
    const slotIndex = wcm.getSlotByWebContentsId(event.sender.id);
    if (slotIndex !== null) win.webContents.send(IPC.STREAM_STATUS, slotIndex, status);
  });

  ipcMain.handle(IPC.AUTH_LOGIN, () => twitch.startLoginFlow());
  ipcMain.handle(IPC.AUTH_LOGOUT, () => {
    store.setAuth(null);
    win.webContents.send(IPC.AUTH_CHANGED, null);
  });
  ipcMain.handle(IPC.GET_FOLLOWING, () => twitch.getFollowingLive());
}
