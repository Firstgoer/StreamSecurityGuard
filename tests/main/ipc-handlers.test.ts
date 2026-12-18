import { ipcMain, shell, BrowserWindow, app, clipboard } from 'electron';
import * as https from 'https';
import * as fs from 'fs';
import { EventEmitter } from 'events';
import { registerIpcHandlers } from '../../src/main/ipc-handlers';
import { IPC } from '../../src/shared/ipc-channels';
import type { WebContents } from 'electron';

jest.mock('https');
jest.mock('fs');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;

const mockUi  = { send: jest.fn() };
const mockWcm = {
  updateAllBounds: jest.fn(),
  destroyView: jest.fn(),
  createView: jest.fn(),
  sendToView: jest.fn(),
  pauseAll: jest.fn(),
  resumeAll: jest.fn(),
  getSlotByWebContentsId: jest.fn(),
  magnify: jest.fn(),
  demagnify: jest.fn(),
};
const mockSlm = {
  killSlot: jest.fn(),
  getHlsUrl: jest.fn(),
  listQualities: jest.fn(),
  setToken: jest.fn(),
};
const mockStore = {
  getPreferences: jest.fn().mockReturnValue({ lowLatency: false }),
  getAuth: jest.fn().mockReturnValue(null),
  setAuth: jest.fn(),
  saveLastSession: jest.fn(),
  getLastSession: jest.fn(),
  savePreset: jest.fn(),
  loadPreset: jest.fn(),
  deletePreset: jest.fn(),
  setDefaultQuality: jest.fn(),
  setAudioMode: jest.fn(),
  setLowLatency: jest.fn(),
  setStreamQuality: jest.fn(),
  clearStreamQualities: jest.fn(),
  setSavePauseState: jest.fn(),
  setSaveQualityState: jest.fn(),
  setChatPanelOpen: jest.fn(),
  setLocale: jest.fn(),
  setHardwareAcceleration: jest.fn(),
};
const mockTwitch = {
  validateAndRefresh: jest.fn(),
  startLoginFlow:     jest.fn().mockResolvedValue(null),
  cancelLogin:        jest.fn(),
  getFollowingAll:    jest.fn().mockResolvedValue({ live: [], offline: [] }),
  getStreamInfo:      jest.fn().mockResolvedValue(null),
  stopTokenCheck:     jest.fn(),
  logout:             jest.fn(),
};
const mockChat = { update: jest.fn(), setModalOpen: jest.fn() };

describe('registerIpcHandlers', () => {
  const handlers: Record<string, AnyFn> = {};
  const listeners: Record<string, AnyFn> = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ev = {} as any;
  const fakeView = {
    webContents: {
      isLoading: jest.fn().mockReturnValue(false),
      once: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(handlers).forEach(k => delete handlers[k]);
    Object.keys(listeners).forEach(k => delete listeners[k]);

    mockStore.getPreferences.mockReturnValue({ lowLatency: false });
    mockSlm.getHlsUrl.mockResolvedValue('https://example.com/stream.m3u8');
    mockWcm.createView.mockReturnValue(fakeView);
    fakeView.webContents.isLoading.mockReturnValue(false);

    (ipcMain.handle as jest.Mock).mockImplementation((ch: string, fn: AnyFn) => { handlers[ch] = fn; });
    (ipcMain.on as jest.Mock).mockImplementation((ch: string, fn: AnyFn) => { listeners[ch] = fn; });

    registerIpcHandlers(
      mockUi as unknown as WebContents,
      mockWcm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockSlm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockStore as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockTwitch as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockChat as any, // eslint-disable-line @typescript-eslint/no-explicit-any
    );
  });

  test('ADD_STREAM kills old slot, creates view, sends loading, then sends PLAYER_LOAD', async () => {
    await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
    expect(mockSlm.killSlot).toHaveBeenCalledWith(0);
    expect(mockWcm.destroyView).toHaveBeenCalledWith(0);
    expect(mockWcm.createView).toHaveBeenCalledWith(0);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'loading');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8');
  });

  test('ADD_STREAM passes lowLatency from preferences to getHlsUrl', async () => {
    mockStore.getPreferences.mockReturnValue({ lowLatency: true });
    await handlers[IPC.ADD_STREAM](ev, 0, 'channel', 'best');
    expect(mockSlm.getHlsUrl).toHaveBeenCalledWith('channel', 'best', true);
  });

  test('ADD_STREAM STREAM_OFFLINE sends offline status', async () => {
    mockSlm.getHlsUrl.mockRejectedValueOnce(new Error('STREAM_OFFLINE'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'offline_ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'offline');
  });

  test('ADD_STREAM NETWORK_ERROR sends network_error status', async () => {
    mockSlm.getHlsUrl.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'network_error');
  });

  test('ADD_STREAM UNAUTHORIZED with successful token refresh retries and succeeds', async () => {
    mockSlm.getHlsUrl
      .mockRejectedValueOnce(new Error('UNAUTHORIZED'))
      .mockResolvedValueOnce('https://example.com/retried.m3u8');
    mockTwitch.validateAndRefresh.mockResolvedValueOnce('new-token');
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockTwitch.validateAndRefresh).toHaveBeenCalledTimes(1);
    expect(mockSlm.setToken).toHaveBeenCalledWith('new-token');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.TOKEN_REFRESHED);
    expect(mockSlm.getHlsUrl).toHaveBeenCalledTimes(2);
  });

  test('ADD_STREAM UNAUTHORIZED with failed refresh sends error status without infinite loop', async () => {
    mockSlm.getHlsUrl.mockRejectedValueOnce(new Error('UNAUTHORIZED'));
    mockTwitch.validateAndRefresh.mockResolvedValueOnce('');
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockTwitch.validateAndRefresh).toHaveBeenCalledTimes(1);
    expect(mockSlm.getHlsUrl).toHaveBeenCalledTimes(1);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error');
  });

  test('ADD_STREAM generic error sends error status', async () => {
    mockSlm.getHlsUrl.mockRejectedValueOnce(new Error('Something unexpected'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error');
  });

  test('REMOVE_STREAM kills slot, destroys view, sends empty status', async () => {
    await handlers[IPC.REMOVE_STREAM](ev, 2);
    expect(mockSlm.killSlot).toHaveBeenCalledWith(2);
    expect(mockWcm.destroyView).toHaveBeenCalledWith(2);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 2, 'empty');
  });

  test('PLAYER_DELAY_REPORT forwards delay to ui when slot is known', () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(3);
    listeners[IPC.PLAYER_DELAY_REPORT]({ sender: { id: 42 } }, 5.5);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_DELAY, 3, 5.5);
  });

  test('PLAYER_DELAY_REPORT is silent when slot is unknown', () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(null);
    expect(() => listeners[IPC.PLAYER_DELAY_REPORT]({ sender: { id: 0 } }, 1)).not.toThrow();
    expect(mockUi.send).not.toHaveBeenCalled();
  });

  test('PLAYER_STATUS_REPORT forwards status to ui', () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(1);
    listeners[IPC.PLAYER_STATUS_REPORT]({ sender: { id: 10 } }, 'playing');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 1, 'playing');
  });

  test('AUTH_LOGOUT ends the Twitch login (token check, in-flight refresh) before clearing auth', async () => {
    await handlers[IPC.AUTH_LOGOUT](ev);
    expect(mockTwitch.logout).toHaveBeenCalledTimes(1);
    expect(mockTwitch.logout.mock.invocationCallOrder[0])
      .toBeLessThan(mockStore.setAuth.mock.invocationCallOrder[0]);
    expect(mockStore.setAuth).toHaveBeenCalledWith(null);
    expect(mockSlm.setToken).toHaveBeenCalledWith('');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, null);
  });

  test('UPDATE_BOUNDS calls wcm.updateAllBounds', async () => {
    const bounds = { 0: { x: 0, y: 0, width: 100, height: 100 } };
    await handlers[IPC.UPDATE_BOUNDS](ev, bounds);
    expect(mockWcm.updateAllBounds).toHaveBeenCalledWith(bounds);
  });

  test('ADD_STREAM when view is loading schedules load via once(did-finish-load)', async () => {
    fakeView.webContents.isLoading.mockReturnValueOnce(true);
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(fakeView.webContents.once).toHaveBeenCalledWith('did-finish-load', expect.any(Function));
    expect(mockWcm.sendToView).not.toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, expect.anything());
  });

  test('REFRESH_STREAM calls startStream', async () => {
    await handlers[IPC.REFRESH_STREAM](ev, 0, 'xqc', 'best');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8');
  });

  test('SET_QUALITY calls startStream', async () => {
    await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', '720p60');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8');
  });

  test('SET_MUTE calls wcm.sendToView with PLAYER_MUTE', async () => {
    await handlers[IPC.SET_MUTE](ev, 1, true);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(1, IPC.PLAYER_MUTE, true);
  });

  test('SET_VOLUME calls wcm.sendToView with PLAYER_VOLUME', async () => {
    await handlers[IPC.SET_VOLUME](ev, 2, 0.75);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(2, IPC.PLAYER_VOLUME, 0.75);
  });

  test('SET_PAUSED with paused=true sends PLAYER_PAUSE', async () => {
    await handlers[IPC.SET_PAUSED](ev, 0, true);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_PAUSE);
  });

  test('SET_PAUSED with paused=false sends PLAYER_RESUME', async () => {
    await handlers[IPC.SET_PAUSED](ev, 0, false);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_RESUME);
  });

  test('MAGNIFY_SLOT calls wcm.magnify', async () => {
    const bounds = { x: 0, y: 0, width: 400, height: 225 };
    await handlers[IPC.MAGNIFY_SLOT](ev, 2, bounds);
    expect(mockWcm.magnify).toHaveBeenCalledWith(2, bounds);
  });

  test('DEMAGNIFY_SLOT calls wcm.demagnify', async () => {
    await handlers[IPC.DEMAGNIFY_SLOT](ev, 3);
    expect(mockWcm.demagnify).toHaveBeenCalledWith(3);
  });

  test('SWAP_STREAMS calls wcm.updateAllBounds', async () => {
    const bounds = { 0: { x: 0, y: 0, width: 100, height: 100 } };
    await handlers[IPC.SWAP_STREAMS](ev, bounds);
    expect(mockWcm.updateAllBounds).toHaveBeenCalledWith(bounds);
  });

  test('ENTER_EDIT_MODE calls wcm.pauseAll', async () => {
    await handlers[IPC.ENTER_EDIT_MODE](ev);
    expect(mockWcm.pauseAll).toHaveBeenCalledTimes(1);
  });

  test('EXIT_EDIT_MODE calls wcm.resumeAll', async () => {
    await handlers[IPC.EXIT_EDIT_MODE](ev);
    expect(mockWcm.resumeAll).toHaveBeenCalledTimes(1);
  });

  describe('EXIT_EDIT_MODE keeps user-paused slots paused', () => {
    const skipped = () => [...(mockWcm.resumeAll.mock.calls[0][0] as Set<number>)].sort();

    test('skips slots the user paused, not ones they resumed', async () => {
      await handlers[IPC.SET_PAUSED](ev, 1, true);
      await handlers[IPC.SET_PAUSED](ev, 3, true);
      await handlers[IPC.SET_PAUSED](ev, 3, false);
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      expect(skipped()).toEqual([1]);
    });

    test('a restart (refresh, quality change, new stream) ends the pause', async () => {
      for (const i of [0, 1, 2]) await handlers[IPC.SET_PAUSED](ev, i, true);
      await handlers[IPC.REFRESH_STREAM](ev, 0, 'a', 'best');
      await handlers[IPC.SET_QUALITY](ev, 1, 'b', '720p60');
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      expect(skipped()).toEqual([2]);
    });

    test('removing a stream or cutting the slot count ends the pause', async () => {
      for (const i of [0, 1, 2]) await handlers[IPC.SET_PAUSED](ev, i, true);
      await handlers[IPC.REMOVE_STREAM](ev, 0);
      await handlers[IPC.SET_SLOT_COUNT](ev, {}, [2]);
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      expect(skipped()).toEqual([1]);
    });
  });

  test('SET_SLOT_COUNT removes slots and updates bounds', async () => {
    const bounds = { 0: { x: 0, y: 0, width: 100, height: 100 } };
    await handlers[IPC.SET_SLOT_COUNT](ev, bounds, [1, 2]);
    expect(mockSlm.killSlot).toHaveBeenCalledWith(1);
    expect(mockSlm.killSlot).toHaveBeenCalledWith(2);
    expect(mockWcm.destroyView).toHaveBeenCalledWith(1);
    expect(mockWcm.destroyView).toHaveBeenCalledWith(2);
    expect(mockWcm.updateAllBounds).toHaveBeenCalledWith(bounds);
  });

  test('SET_DEFAULT_QUALITY calls store.setDefaultQuality', async () => {
    await handlers[IPC.SET_DEFAULT_QUALITY](ev, '720p60');
    expect(mockStore.setDefaultQuality).toHaveBeenCalledWith('720p60');
  });

  test('SET_AUDIO_MODE calls store.setAudioMode', async () => {
    await handlers[IPC.SET_AUDIO_MODE](ev, 'single');
    expect(mockStore.setAudioMode).toHaveBeenCalledWith('single');
  });

  test('SET_LOW_LATENCY calls store.setLowLatency', async () => {
    await handlers[IPC.SET_LOW_LATENCY](ev, true);
    expect(mockStore.setLowLatency).toHaveBeenCalledWith(true);
  });

  test('SET_STREAM_QUALITY calls store.setStreamQuality', async () => {
    await handlers[IPC.SET_STREAM_QUALITY](ev, 'xqc', '1080p60');
    expect(mockStore.setStreamQuality).toHaveBeenCalledWith('xqc', '1080p60');
  });

  test('CLEAR_STREAM_QUALITIES calls store.clearStreamQualities', async () => {
    await handlers[IPC.CLEAR_STREAM_QUALITIES](ev);
    expect(mockStore.clearStreamQualities).toHaveBeenCalledTimes(1);
  });

  test('SET_SAVE_PAUSE_STATE calls store.setSavePauseState', async () => {
    await handlers[IPC.SET_SAVE_PAUSE_STATE](ev, false);
    expect(mockStore.setSavePauseState).toHaveBeenCalledWith(false);
  });

  test('SET_SAVE_QUALITY_STATE calls store.setSaveQualityState', async () => {
    await handlers[IPC.SET_SAVE_QUALITY_STATE](ev, false);
    expect(mockStore.setSaveQualityState).toHaveBeenCalledWith(false);
  });

  test('SET_CHAT_PANEL_OPEN calls store.setChatPanelOpen', async () => {
    await handlers[IPC.SET_CHAT_PANEL_OPEN](ev, true);
    expect(mockStore.setChatPanelOpen).toHaveBeenCalledWith(true);
  });

  test('SET_LOCALE calls store.setLocale', async () => {
    await handlers[IPC.SET_LOCALE](ev, 'ru');
    expect(mockStore.setLocale).toHaveBeenCalledWith('ru');
  });

  test('GET_AVAILABLE_QUALITIES calls slm.listQualities', async () => {
    mockSlm.listQualities.mockResolvedValueOnce(['1080p60', 'best']);
    const result = await handlers[IPC.GET_AVAILABLE_QUALITIES](ev, 'xqc');
    expect(mockSlm.listQualities).toHaveBeenCalledWith('xqc');
    expect(result).toEqual(['1080p60', 'best']);
  });

  test('GET_STREAM_INFO calls twitch.getStreamInfo', async () => {
    mockTwitch.getStreamInfo.mockResolvedValueOnce({ viewerCount: 100, startedAt: '2024-01-01T00:00:00Z' });
    const result = await handlers[IPC.GET_STREAM_INFO](ev, 'xqc');
    expect(result?.viewerCount).toBe(100);
  });

  test('SAVE_SESSION calls store.saveLastSession', async () => {
    const session = { slotCount: 4, streams: [], mainSlot: null, audioSlot: 0, mutedSlots: [], volumes: [], pausedSlots: [] };
    await handlers[IPC.SAVE_SESSION](ev, session);
    expect(mockStore.saveLastSession).toHaveBeenCalledWith(session);
  });

  test('LOAD_SESSION calls store.getLastSession', async () => {
    mockStore.getLastSession.mockReturnValueOnce(null);
    const result = await handlers[IPC.LOAD_SESSION](ev);
    expect(mockStore.getLastSession).toHaveBeenCalledTimes(1);
    expect(result).toBeNull();
  });

  test('SAVE_PRESET calls store.savePreset', async () => {
    const preset = { name: 'Morning', streams: [], slotCount: 4 };
    await handlers[IPC.SAVE_PRESET](ev, preset);
    expect(mockStore.savePreset).toHaveBeenCalledWith(preset);
  });

  test('LOAD_PRESET calls store.loadPreset', async () => {
    mockStore.loadPreset.mockReturnValueOnce({ name: 'Morning', streams: [], slotCount: 4 });
    const result = await handlers[IPC.LOAD_PRESET](ev, 'Morning');
    expect(result?.name).toBe('Morning');
  });

  test('DELETE_PRESET calls store.deletePreset', async () => {
    await handlers[IPC.DELETE_PRESET](ev, 'Morning');
    expect(mockStore.deletePreset).toHaveBeenCalledWith('Morning');
  });

  test('SET_STATS_ENABLED calls wcm.sendToView with PLAYER_STATS_TOGGLE', async () => {
    await handlers[IPC.SET_STATS_ENABLED](ev, 0, true);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_STATS_TOGGLE, true);
  });

  test('PLAYER_STATS_REPORT forwards stats to ui when slot is known', () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(2);
    const stats = { width: 1920, height: 1080, bufferLength: 1.5, bandwidth: 5000 };
    listeners[IPC.PLAYER_STATS_REPORT]({ sender: { id: 5 } }, stats);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATS, 2, stats);
  });

  test('PLAYER_STATS_REPORT is silent when slot is unknown', () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(null);
    listeners[IPC.PLAYER_STATS_REPORT]({ sender: { id: 99 } }, {});
    expect(mockUi.send).not.toHaveBeenCalled();
  });

  test('AUTH_GET calls store.getAuth', async () => {
    mockStore.getAuth.mockReturnValueOnce({ twitchToken: 't', refreshToken: 'r', username: 'u', avatar: '' });
    const result = await handlers[IPC.AUTH_GET](ev);
    expect(result?.username).toBe('u');
  });

  test('AUTH_LOGIN starts the device flow and returns the code info', async () => {
    const info = { userCode: 'ABCD', verificationUri: 'https://www.twitch.tv/activate', expiresIn: 1800 };
    mockTwitch.startLoginFlow.mockResolvedValueOnce(info);
    const result = await handlers[IPC.AUTH_LOGIN](ev);
    expect(mockTwitch.startLoginFlow).toHaveBeenCalledTimes(1);
    expect(result).toEqual(info);
  });

  test('AUTH_LOGIN_CANCEL cancels the device flow', async () => {
    await handlers[IPC.AUTH_LOGIN_CANCEL](ev);
    expect(mockTwitch.cancelLogin).toHaveBeenCalledTimes(1);
  });

  test('GET_FOLLOWING calls twitch.getFollowingAll', async () => {
    await handlers[IPC.GET_FOLLOWING](ev);
    expect(mockTwitch.getFollowingAll).toHaveBeenCalledTimes(1);
  });

  test('PLAYER_FETCH_HLS fetches buffer via https.get', async () => {
    const mockReq = { on: jest.fn() };
    (https.get as jest.Mock).mockImplementationOnce((_url: unknown, _opts: unknown, cb: (res: any) => void) => {
      const res = new EventEmitter() as any;
      res.statusCode = 200;
      cb(res);
      process.nextTick(() => {
        res.emit('data', Buffer.from('HLS data'));
        res.emit('end');
      });
      return mockReq;
    });

    const result = await handlers[IPC.PLAYER_FETCH_HLS]({ sender: {} }, 'https://example.com/seg.ts');
    expect(result).toBeInstanceOf(Buffer);
    expect(result.toString()).toBe('HLS data');
  });

  test('PLAYER_FETCH_HLS rejects on non-200 status', async () => {
    (https.get as jest.Mock).mockImplementationOnce((_url: unknown, _opts: unknown, cb: (res: any) => void) => {
      const res = new EventEmitter() as any;
      res.statusCode = 404;
      cb(res);
      process.nextTick(() => res.emit('end'));
      return { on: jest.fn() };
    });

    await expect(handlers[IPC.PLAYER_FETCH_HLS]({ sender: {} }, 'https://example.com/seg.ts')).rejects.toThrow('HTTP 404');
  });

  test('PLAYER_FETCH_HLS rejects on network error', async () => {
    (https.get as jest.Mock).mockImplementationOnce((_url: unknown, _opts: unknown, _cb: unknown) => {
      const req = new EventEmitter();
      process.nextTick(() => req.emit('error', new Error('net::ERR_FAILED')));
      return req;
    });

    await expect(handlers[IPC.PLAYER_FETCH_HLS]({ sender: {} }, 'https://example.com/seg.ts')).rejects.toThrow('net::ERR_FAILED');
  });

  test('OPEN_EXTERNAL calls shell.openExternal', async () => {
    await handlers[IPC.OPEN_EXTERNAL](ev, 'https://example.com');
    expect(shell.openExternal).toHaveBeenCalledWith('https://example.com');
  });

  test('CLIPBOARD_WRITE writes text to the system clipboard', async () => {
    await handlers[IPC.CLIPBOARD_WRITE](ev, 'ABCD1234');
    expect(clipboard.writeText).toHaveBeenCalledWith('ABCD1234');
  });

  test('CHAT_UPDATE calls chat.update', async () => {
    const args = { open: true, channel: 'xqc', x: 0, y: 0, width: 300, height: 600 };
    await handlers[IPC.CHAT_UPDATE](ev, args);
    expect(mockChat.update).toHaveBeenCalledWith(args);
  });

  test('SET_MODAL_OPEN calls chat.setModalOpen', async () => {
    await handlers[IPC.SET_MODAL_OPEN](ev, true);
    expect(mockChat.setModalOpen).toHaveBeenCalledWith(true);
  });

  test('SET_ALWAYS_ON_TOP calls BrowserWindow setAlwaysOnTop', async () => {
    const mockWin = { setAlwaysOnTop: jest.fn() };
    (BrowserWindow.fromWebContents as jest.Mock) = jest.fn().mockReturnValue(mockWin);
    await handlers[IPC.SET_ALWAYS_ON_TOP](ev, true);
    expect(mockWin.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating');
  });

  test('SET_HARDWARE_ACCELERATION calls store and writes hw-prefs.json', async () => {
    (app.getPath as jest.Mock).mockReturnValue('/tmp');
    await handlers[IPC.SET_HARDWARE_ACCELERATION](ev, false);
    expect(mockStore.setHardwareAcceleration).toHaveBeenCalledWith(false);
    expect(fs.writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining('hw-prefs.json'),
      JSON.stringify({ hardwareAcceleration: false }),
      'utf8',
    );
  });

  test('RESTART_APP relaunches through a normal quit (bounds and session get saved), not app.exit', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = app as any;
    a.relaunch = jest.fn();
    a.quit = jest.fn();
    a.exit = jest.fn();
    await handlers[IPC.RESTART_APP](ev);
    expect(a.relaunch).toHaveBeenCalledTimes(1);
    expect(a.quit).toHaveBeenCalledTimes(1);
    expect(a.exit).not.toHaveBeenCalled();
  });

  test('RESTART_APP uses the restart function main.ts passes in', async () => {
    const restart = jest.fn();
    registerIpcHandlers(
      mockUi as unknown as WebContents,
      mockWcm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockSlm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockStore as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockTwitch as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockChat as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      restart,
    );
    await handlers[IPC.RESTART_APP](ev);
    expect(restart).toHaveBeenCalledTimes(1);
  });

  test('concurrent ADD_STREAM: second call wins — first call suppressed after getHlsUrl resolves', async () => {
    // Arrange: first call's getHlsUrl is slow (deferred), second call resolves immediately
    let resolveFirst!: (url: string) => void;
    const firstHlsPromise = new Promise<string>(res => { resolveFirst = res; });
    mockSlm.getHlsUrl
      .mockReturnValueOnce(firstHlsPromise)             // first call hangs
      .mockResolvedValueOnce('https://example.com/second.m3u8'); // second call fast

    const first  = handlers[IPC.ADD_STREAM](ev, 0, 'ch1', 'best');
    const second = handlers[IPC.ADD_STREAM](ev, 0, 'ch2', 'best');
    await second; // second completes before first

    // Now let the first call's getHlsUrl resolve
    resolveFirst('https://example.com/first.m3u8');
    await first;

    // sendToView should only have been called once (for the second/winning call)
    const playerLoadCalls = (mockWcm.sendToView as jest.Mock).mock.calls.filter(
      ([, channel]) => channel === IPC.PLAYER_LOAD
    );
    expect(playerLoadCalls).toHaveLength(1);
    expect(playerLoadCalls[0][2]).toBe('https://example.com/second.m3u8');
  });

  test('REMOVE_STREAM during ADD_STREAM suppresses inflight sendToView', async () => {
    let resolveHls!: (url: string) => void;
    mockSlm.getHlsUrl.mockReturnValueOnce(new Promise<string>(res => { resolveHls = res; }));

    const add = handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    await handlers[IPC.REMOVE_STREAM](ev, 0);

    resolveHls('https://example.com/stream.m3u8');
    await add;

    const playerLoadCalls = (mockWcm.sendToView as jest.Mock).mock.calls.filter(
      ([, channel]) => channel === IPC.PLAYER_LOAD
    );
    expect(playerLoadCalls).toHaveLength(0);
  });

  test('ADD_STREAM stale gen in catch block returns early without sending status', async () => {
    let rejectFirst!: (err: Error) => void;
    mockSlm.getHlsUrl
      .mockReturnValueOnce(new Promise<string>((_, rej) => { rejectFirst = rej; }))
      .mockResolvedValueOnce('https://example.com/second.m3u8');

    const first = handlers[IPC.ADD_STREAM](ev, 0, 'ch1', 'best');
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch2', 'best');

    (mockUi.send as jest.Mock).mockClear();
    rejectFirst(new Error('STREAM_OFFLINE'));
    await first;

    // Stale gen → early return → no status sent for the error
    expect(mockUi.send).not.toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'offline');
  });

  test('ADD_STREAM stale gen after token refresh returns early', async () => {
    let resolveRefresh!: (token: string) => void;
    mockSlm.getHlsUrl
      .mockRejectedValueOnce(new Error('UNAUTHORIZED'))
      .mockResolvedValueOnce('https://example.com/second.m3u8');
    mockTwitch.validateAndRefresh.mockReturnValueOnce(
      new Promise<string>(res => { resolveRefresh = res; })
    );

    const first = handlers[IPC.ADD_STREAM](ev, 0, 'ch1', 'best');
    // Let first call reach validateAndRefresh
    await new Promise(r => process.nextTick(r));
    await new Promise(r => process.nextTick(r));

    // Start second call — bumps the generation
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch2', 'best');

    (mockUi.send as jest.Mock).mockClear();
    resolveRefresh('new-token');
    await first;

    // Stale gen check prevents retry: ch1 UNAUTHORIZED (1) + ch2 success (1) = 2, no retry for ch1
    expect(mockSlm.getHlsUrl).toHaveBeenCalledTimes(2);
  });

  test('SET_SLOT_COUNT increments existing generation counter (non-zero start)', async () => {
    // First call to ADD_STREAM sets generation for slot 0 to 1
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    // Now SET_SLOT_COUNT for slot 0 should increment from 1 → 2 (covers left branch of ?? 0)
    await handlers[IPC.SET_SLOT_COUNT](ev, {}, [0]);
    expect(mockSlm.killSlot).toHaveBeenCalledWith(0);
  });

  test('SET_ALWAYS_ON_TOP does not throw when BrowserWindow.fromWebContents returns null', () => {
    (BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(null);
    expect(() => handlers[IPC.SET_ALWAYS_ON_TOP](ev, true)).not.toThrow();
  });
});
