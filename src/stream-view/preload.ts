import 'electron-log/preload';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';
import type { MinAutoQuality, PlayerLoadOptions, Quality, StreamStats } from '../shared/types';

contextBridge.exposeInMainWorld('streamAPI', {
  onLoad:   (cb: (url: string, options: PlayerLoadOptions) => void) => {
    ipcRenderer.on(IPC.PLAYER_LOAD,   (_e, url: string, options?: PlayerLoadOptions) => cb(url, options ?? { lowLatency: false, catchUp: true }));
  },
  onCatchUp: (cb: (enabled: boolean) => void) => {
    ipcRenderer.on(IPC.PLAYER_CATCH_UP, (_e, enabled: boolean) => cb(enabled));
  },
  onMinAutoQuality: (cb: (min: MinAutoQuality) => void) => {
    ipcRenderer.on(IPC.PLAYER_MIN_AUTO_QUALITY, (_e, min: MinAutoQuality) => cb(min));
  },
  onSetQuality: (cb: (quality: Quality) => void) => {
    ipcRenderer.on(IPC.PLAYER_SET_QUALITY, (_e, quality: Quality) => cb(quality));
  },
  onMute:   (cb: (muted: boolean, fade: boolean) => void) => {
    ipcRenderer.on(IPC.PLAYER_MUTE,   (_e, muted: boolean, fade?: boolean) => cb(muted, fade === true));
  },
  onPause:  (cb: () => void) => {
    ipcRenderer.on(IPC.PLAYER_PAUSE,  () => cb());
  },
  onResume: (cb: () => void) => {
    ipcRenderer.on(IPC.PLAYER_RESUME, () => cb());
  },
  onVolume: (cb: (volume: number) => void) => {
    ipcRenderer.on(IPC.PLAYER_VOLUME, (_e, volume: number) => cb(volume));
  },
  onStatsEnabled: (cb: (enabled: boolean) => void) => {
    ipcRenderer.on(IPC.PLAYER_STATS_TOGGLE, (_e, enabled: boolean) => cb(enabled));
  },
  reportDelay:  (delay: number)  => ipcRenderer.send(IPC.PLAYER_DELAY_REPORT, delay),
  reportStatus: (status: string) => ipcRenderer.send(IPC.PLAYER_STATUS_REPORT, status),
  reportStats:  (stats: StreamStats) =>
    ipcRenderer.send(IPC.PLAYER_STATS_REPORT, stats),
  reportLevels: (names: string[]) => ipcRenderer.send(IPC.PLAYER_LEVELS_REPORT, names),
  reportLevel:  (name: string | null) => ipcRenderer.send(IPC.PLAYER_LEVEL_REPORT, name),
  reportFrozen: (frozen: boolean) => ipcRenderer.send(IPC.PLAYER_FROZEN_REPORT, frozen),
  fetchHls:     (url: string, requestId: number) => ipcRenderer.invoke(IPC.PLAYER_FETCH_HLS, url, requestId),
  abortHls:     (requestId: number) => ipcRenderer.send(IPC.PLAYER_ABORT_HLS, requestId),
});
