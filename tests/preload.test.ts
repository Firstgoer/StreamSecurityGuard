import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../src/shared/ipc-channels';
import type { ElectronAPI } from '../src/preload';

jest.mock('electron-log/preload', () => ({}));

let api: ElectronAPI;

beforeAll(() => {
  require('../src/preload');
  const call = (contextBridge.exposeInMainWorld as jest.Mock).mock.calls[0];
  expect(call[0]).toBe('electronAPI');
  api = call[1];
});

beforeEach(() => jest.clearAllMocks());

describe('preload push events', () => {
  it('forwards the event arguments without the IPC event', () => {
    const cb = jest.fn();
    api.onStreamStatus(cb);
    const [channel, wrapper] = (ipcRenderer.on as jest.Mock).mock.calls[0];
    expect(channel).toBe(IPC.STREAM_STATUS);
    wrapper({}, 2, 'playing');
    expect(cb).toHaveBeenCalledWith(2, 'playing', undefined);
    wrapper({}, 2, 'error', 'unauthorized');
    expect(cb).toHaveBeenLastCalledWith(2, 'error', 'unauthorized');
  });

  it('every on* returns an unsubscribe that removes exactly the listener it added', () => {
    const subscribers = Object.entries(api).filter(([name]) => /^on[A-Z]/.test(name));
    expect(subscribers.length).toBeGreaterThan(10);
    for (const [, subscribe] of subscribers) {
      (ipcRenderer.on as jest.Mock).mockClear();
      (ipcRenderer.removeListener as jest.Mock).mockClear();
      const unsubscribe = (subscribe as (cb: () => void) => () => void)(jest.fn());
      expect(typeof unsubscribe).toBe('function');
      const [channel, wrapper] = (ipcRenderer.on as jest.Mock).mock.calls[0];
      expect(ipcRenderer.removeListener).not.toHaveBeenCalled();
      unsubscribe();
      expect(ipcRenderer.removeListener).toHaveBeenCalledWith(channel, wrapper);
      expect(Object.values(IPC)).toContain(channel);
    }
  });

  it('listens to prefs:init through the IPC constant', () => {
    const cb = jest.fn();
    api.onPrefsInit(cb);
    const [channel, wrapper] = (ipcRenderer.on as jest.Mock).mock.calls[0];
    expect(channel).toBe(IPC.PREFS_INIT);
    wrapper({}, { audioMode: 'multi' }, [], {}, '1.0.0', true, { xqc: 0.5 });
    expect(cb).toHaveBeenCalledWith({ audioMode: 'multi' }, [], {}, '1.0.0', true, { xqc: 0.5 });
  });
});

describe('preload invokes', () => {
  it('getAppInfo pulls the app version and streamlink status from main', async () => {
    const info = { appVersion: '1.2.1', streamlinkStatus: null, updatedTo: null };
    (ipcRenderer.invoke as jest.Mock).mockResolvedValueOnce(info);
    await expect(api.getAppInfo()).resolves.toBe(info);
    expect(ipcRenderer.invoke).toHaveBeenCalledWith(IPC.APP_INFO_GET);
  });

  it('checkForUpdates asks main for a manual check and resolves its result', async () => {
    const result = { app: { state: 'upToDate' }, streamlink: 'upToDate' };
    (ipcRenderer.invoke as jest.Mock).mockResolvedValueOnce(result);
    await expect(api.checkForUpdates()).resolves.toBe(result);
    expect(ipcRenderer.invoke).toHaveBeenCalledWith(IPC.CHECK_FOR_UPDATES);
  });

  it('setChannelVolume and clearChannelVolumes go through their IPC channels', async () => {
    await api.setChannelVolume('xqc', 0.4);
    expect(ipcRenderer.invoke).toHaveBeenCalledWith(IPC.SET_CHANNEL_VOLUME, 'xqc', 0.4);
    await api.clearChannelVolumes();
    expect(ipcRenderer.invoke).toHaveBeenCalledWith(IPC.CLEAR_CHANNEL_VOLUMES);
  });

  it('installUpdate asks main to quit and install', async () => {
    (ipcRenderer.invoke as jest.Mock).mockResolvedValueOnce(true);
    await expect(api.installUpdate()).resolves.toBe(true);
    expect(ipcRenderer.invoke).toHaveBeenCalledWith(IPC.INSTALL_UPDATE);
  });
});
