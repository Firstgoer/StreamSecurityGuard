import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-channels';

contextBridge.exposeInMainWorld('streamAPI', {
  onLoad:   (cb: (url: string) => void) =>
    ipcRenderer.on(IPC.PLAYER_LOAD,   (_e, url: string) => cb(url)),
  onMute:   (cb: (muted: boolean) => void) =>
    ipcRenderer.on(IPC.PLAYER_MUTE,   (_e, muted: boolean) => cb(muted)),
  onPause:  (cb: () => void) =>
    ipcRenderer.on(IPC.PLAYER_PAUSE,  () => cb()),
  onResume: (cb: () => void) =>
    ipcRenderer.on(IPC.PLAYER_RESUME, () => cb()),
  onStop:   (cb: () => void) =>
    ipcRenderer.on(IPC.PLAYER_STOP,   () => cb()),
  reportDelay:  (delay: number)  => ipcRenderer.send(IPC.PLAYER_DELAY_REPORT, delay),
  reportStatus: (status: string) => ipcRenderer.send(IPC.PLAYER_STATUS_REPORT, status),
  fetchHls:     (url: string)    => ipcRenderer.invoke(IPC.PLAYER_FETCH_HLS, url),
});
