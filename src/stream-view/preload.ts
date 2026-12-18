import 'electron-log/preload';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';

contextBridge.exposeInMainWorld('streamAPI', {
  onLoad:   (cb: (url: string) => void) => {
    ipcRenderer.on(IPC.PLAYER_LOAD,   (_e, url: string) => cb(url));
  },
  onMute:   (cb: (muted: boolean) => void) => {
    ipcRenderer.on(IPC.PLAYER_MUTE,   (_e, muted: boolean) => cb(muted));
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
  reportStats:  (stats: { width: number; height: number; bufferLength: number; bandwidth: number }) =>
    ipcRenderer.send(IPC.PLAYER_STATS_REPORT, stats),
  fetchHls:     (url: string, requestId: number) => ipcRenderer.invoke(IPC.PLAYER_FETCH_HLS, url, requestId),
  abortHls:     (requestId: number) => ipcRenderer.send(IPC.PLAYER_ABORT_HLS, requestId),
});
