import { ipcMain, shell, BrowserWindow, app, clipboard } from 'electron';
import { getBuffer } from '../../src/main/http';
import * as fs from 'fs';
import { registerIpcHandlers, STALE_RESUME_DELAY_S } from '../../src/main/ipc-handlers';
import { IPC } from '../../src/shared/ipc-channels';
import type { WebContents } from 'electron';

jest.mock('../../src/main/http', () => ({ getBuffer: jest.fn() }));
jest.mock('fs');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...args: any[]) => any;

const mockUi  = { send: jest.fn() };
const mockWcm = {
  updateAllBounds: jest.fn(),
  destroyView: jest.fn(),
  createView: jest.fn(),
  sendToView: jest.fn(),
  sendToAll: jest.fn(),
  pauseAll: jest.fn(),
  resumeAll: jest.fn(),
  getSlotByWebContentsId: jest.fn(),
  magnify: jest.fn(),
  demagnify: jest.fn(),
  swapViews: jest.fn(),
};
/** streamlink's answer for a channel without a multivariant playlist: one rendition URL. */
function single(url: string) {
  return { master: null, streams: { best: url, '720p60': url, '480p': url }, qualities: ['720p60', '480p'], meta: { title: 'T', category: 'C' } };
}
/** streamlink's answer with Twitch's multivariant playlist. */
const MASTER = 'https://usher.ttvnw.net/api/v2/channel/hls/xqc.m3u8';
function withMaster() {
  return { master: MASTER, streams: { best: 'https://a.ttvnw.net/best.m3u8' }, qualities: ['1080p60'], meta: { title: 'Live!', category: 'Chess' } };
}
const mockSlm = {
  killSlot: jest.fn(),
  resolve: jest.fn(),
};
const mockStore = {
  getPreferences: jest.fn().mockReturnValue({ lowLatency: false, catchUp: true }),
  getAuth: jest.fn().mockReturnValue(null),
  setAuth: jest.fn(),
  saveLastSession: jest.fn(),
  getLastSession: jest.fn(),
  savePreset: jest.fn(),
  deletePreset: jest.fn(),
  setDefaultQuality: jest.fn(),
  setAudioMode: jest.fn(),
  setLowLatency: jest.fn(),
  setCatchUp: jest.fn(),
  setMinAutoQuality: jest.fn(),
  setStreamQuality: jest.fn(),
  clearStreamQualities: jest.fn(),
  setChannelVolume: jest.fn(),
  clearChannelVolumes: jest.fn(),
  setSavePauseState: jest.fn(),
  setSaveQualityState: jest.fn(),
  setChatPanelOpen: jest.fn(),
  setLocale: jest.fn(),
  setHardwareAcceleration: jest.fn(),
  setAlwaysOnTop: jest.fn(),
  setChatPanelWidth: jest.fn(),
  addRecentChannel: jest.fn(),
  getRecentChannels: jest.fn().mockReturnValue(['shroud']),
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
const mockChat = { update: jest.fn(), setModalOpen: jest.fn(), popOut: jest.fn() };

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

    mockStore.getPreferences.mockReturnValue({ lowLatency: false, catchUp: true });
    mockSlm.resolve.mockResolvedValue(single('https://example.com/stream.m3u8'));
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

  // Handlers that only forward their arguments: [channel, args, target, expected call args].
  // A sentinel return value checks that the handler passes the target's result back.
  const bounds = { x: 0, y: 0, width: 400, height: 225 };
  const session = { slotCount: 4, streams: [], mainSlot: null, audioSlot: 0, mutedSlots: [], volumes: [], pausedSlots: [] };
  const preset = { name: 'Morning', streams: [], slotCount: 4 };
  const chatArgs = { open: true, channel: 'xqc', x: 0, y: 0, width: 300, height: 600 };
  const wiring: [string, unknown[], () => jest.Mock, unknown[]][] = [
    [IPC.UPDATE_BOUNDS,          [{ 0: bounds }],       () => mockWcm.updateAllBounds,       [{ 0: bounds }]],
    [IPC.SET_MUTE,               [1, true],             () => mockWcm.sendToView,            [1, IPC.PLAYER_MUTE, true]],
    [IPC.SET_MUTE,               [1, false, true],      () => mockWcm.sendToView,            [1, IPC.PLAYER_MUTE, false, true]],
    [IPC.SET_VOLUME,             [2, 0.75],             () => mockWcm.sendToView,            [2, IPC.PLAYER_VOLUME, 0.75]],
    [IPC.SET_STATS_ENABLED,      [0, true],             () => mockWcm.sendToView,            [0, IPC.PLAYER_STATS_TOGGLE, true]],
    [IPC.MAGNIFY_SLOT,           [2, bounds],           () => mockWcm.magnify,               [2, bounds]],
    [IPC.DEMAGNIFY_SLOT,         [3],                   () => mockWcm.demagnify,             [3]],
    [IPC.SET_DEFAULT_QUALITY,    ['720p60'],            () => mockStore.setDefaultQuality,   ['720p60']],
    [IPC.SET_AUDIO_MODE,         ['single'],            () => mockStore.setAudioMode,        ['single']],
    [IPC.SET_LOW_LATENCY,        [true],                () => mockStore.setLowLatency,       [true]],
    [IPC.SET_STREAM_QUALITY,     ['xqc', '1080p60'],    () => mockStore.setStreamQuality,    ['xqc', '1080p60']],
    [IPC.CLEAR_STREAM_QUALITIES, [],                    () => mockStore.clearStreamQualities, []],
    [IPC.SET_CHANNEL_VOLUME,     ['xqc', 0.4],          () => mockStore.setChannelVolume,    ['xqc', 0.4]],
    [IPC.CLEAR_CHANNEL_VOLUMES,  [],                    () => mockStore.clearChannelVolumes, []],
    [IPC.SET_SAVE_PAUSE_STATE,   [false],               () => mockStore.setSavePauseState,   [false]],
    [IPC.SET_SAVE_QUALITY_STATE, [false],               () => mockStore.setSaveQualityState, [false]],
    [IPC.SET_CHAT_PANEL_OPEN,    [true],                () => mockStore.setChatPanelOpen,    [true]],
    [IPC.SET_LOCALE,             ['ru'],                () => mockStore.setLocale,           ['ru']],
    [IPC.SAVE_SESSION,           [session],             () => mockStore.saveLastSession,     [session]],
    [IPC.LOAD_SESSION,           [],                    () => mockStore.getLastSession,      []],
    [IPC.SAVE_PRESET,            [preset],              () => mockStore.savePreset,          [preset]],
    [IPC.DELETE_PRESET,          ['Morning'],           () => mockStore.deletePreset,        ['Morning']],
    [IPC.GET_STREAM_INFO,        ['xqc'],               () => mockTwitch.getStreamInfo,      ['xqc']],
    [IPC.AUTH_LOGIN,             [],                    () => mockTwitch.startLoginFlow,     []],
    [IPC.AUTH_LOGIN_CANCEL,      [],                    () => mockTwitch.cancelLogin,        []],
    [IPC.GET_FOLLOWING,          [],                    () => mockTwitch.getFollowingAll,    []],
    [IPC.CLIPBOARD_WRITE,        ['ABCD1234'],          () => clipboard.writeText as jest.Mock, ['ABCD1234']],
    [IPC.CHAT_UPDATE,            [chatArgs],            () => mockChat.update,               [chatArgs]],
    [IPC.SET_MODAL_OPEN,         [true],                () => mockChat.setModalOpen,         [true]],
  ];

  test.each(wiring)('%s forwards to its target', async (channel, args, target, expected) => {
    const sentinel = { result: channel };
    target().mockReturnValueOnce(sentinel);
    const result = await handlers[channel](ev, ...args);
    expect(target()).toHaveBeenCalledTimes(1);
    expect(target()).toHaveBeenCalledWith(...expected);
    // The view and bounds handlers return nothing.
    const isVoid = [mockWcm.sendToView, mockWcm.updateAllBounds, mockWcm.magnify, mockWcm.demagnify].includes(target());
    expect(result).toBe(isVoid ? undefined : sentinel);
  });

  test('ADD_STREAM kills old slot, creates view, sends loading, then sends PLAYER_LOAD', async () => {
    await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
    expect(mockSlm.killSlot).toHaveBeenCalledWith(0);
    expect(mockWcm.destroyView).toHaveBeenCalledWith(0);
    expect(mockWcm.createView).toHaveBeenCalledWith(0);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'loading');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
  });

  test('SET_CATCH_UP persists and tells every playing view at once', async () => {
    await handlers[IPC.SET_CATCH_UP](ev, false);
    expect(mockStore.setCatchUp).toHaveBeenCalledWith(false);
    expect(mockWcm.sendToAll).toHaveBeenCalledWith(IPC.PLAYER_CATCH_UP, false);
  });

  test('SET_MIN_AUTO_QUALITY persists and tells every view; unknown values are ignored', async () => {
    await handlers[IPC.SET_MIN_AUTO_QUALITY](ev, '480p');
    expect(mockStore.setMinAutoQuality).toHaveBeenCalledWith('480p');
    expect(mockWcm.sendToAll).toHaveBeenCalledWith(IPC.PLAYER_MIN_AUTO_QUALITY, '480p');
    mockStore.setMinAutoQuality.mockClear();
    mockWcm.sendToAll.mockClear();
    await handlers[IPC.SET_MIN_AUTO_QUALITY](ev, '1440p');
    expect(mockStore.setMinAutoQuality).not.toHaveBeenCalled();
    expect(mockWcm.sendToAll).not.toHaveBeenCalled();
  });

  test('PLAYER_LOAD carries the lowest auto quality (any when never set)', async () => {
    mockStore.getPreferences.mockReturnValue({ lowLatency: false, minAutoQuality: '720p' });
    await handlers[IPC.ADD_STREAM](ev, 0, 'channel', 'auto');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ minAutoQuality: '720p' }));
    mockStore.getPreferences.mockReturnValue({ lowLatency: false });
    await handlers[IPC.ADD_STREAM](ev, 1, 'channel', 'auto');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(1, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ minAutoQuality: 'any' }));
  });

  test('PLAYER_LOAD carries the catch-up setting (off when saved off)', async () => {
    mockStore.getPreferences.mockReturnValue({ lowLatency: true, catchUp: false });
    await handlers[IPC.ADD_STREAM](ev, 0, 'channel', 'best');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: true, catchUp: false }));
  });

  test('ADD_STREAM passes lowLatency from preferences to resolve', async () => {
    mockStore.getPreferences.mockReturnValue({ lowLatency: true });
    await handlers[IPC.ADD_STREAM](ev, 0, 'channel', 'best');
    expect(mockSlm.resolve).toHaveBeenCalledWith('channel', true, 0);
  });

  test('PLAYER_LOAD tells the player the low-latency setting read at start time', async () => {
    mockStore.getPreferences.mockReturnValue({ lowLatency: true });
    await handlers[IPC.ADD_STREAM](ev, 0, 'channel', 'best');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: true, catchUp: true }));
    // Turned off later: the next refresh plays without it.
    mockStore.getPreferences.mockReturnValue({ lowLatency: false, catchUp: true });
    (mockWcm.sendToView as jest.Mock).mockClear();
    await handlers[IPC.REFRESH_STREAM](ev, 0, 'channel', 'best');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
  });

  test('ADD_STREAM STREAM_OFFLINE sends offline status', async () => {
    mockSlm.resolve.mockRejectedValueOnce(new Error('STREAM_OFFLINE'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'offline_ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'offline');
  });

  test('ADD_STREAM NETWORK_ERROR sends network_error status', async () => {
    mockSlm.resolve.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'network_error');
  });

  test('ADD_STREAM UNAUTHORIZED is a plain error for that slot: no token refresh, no retry, no reload', async () => {
    mockSlm.resolve.mockRejectedValueOnce(new Error('UNAUTHORIZED'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockTwitch.validateAndRefresh).not.toHaveBeenCalled();
    expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error', 'unauthorized');
    expect(mockUi.send.mock.calls.map(([ch]) => ch)).not.toContain('auth:token-refreshed');
  });

  test('ADD_STREAM generic error sends error status with the unknown reason', async () => {
    mockSlm.resolve.mockRejectedValueOnce(new Error('Something unexpected'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error', 'unknown');
  });

  test('ADD_STREAM NOT_FOUND sends error with the not_found reason', async () => {
    mockSlm.resolve.mockRejectedValueOnce(new Error('NOT_FOUND'));
    await handlers[IPC.ADD_STREAM](ev, 0, 'no such name', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error', 'not_found');
  });

  test('ADD_STREAM with streamlink missing (ENOENT) sends error with the streamlink_missing reason', async () => {
    mockSlm.resolve.mockRejectedValueOnce(Object.assign(new Error('spawn streamlink ENOENT'), { code: 'ENOENT' }));
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'error', 'streamlink_missing');
  });

  test('a player-reported status goes out without a reason', async () => {
    mockWcm.getSlotByWebContentsId.mockReturnValueOnce(1);
    listeners[IPC.PLAYER_STATUS_REPORT]({ sender: { id: 5 } }, 'error');
    expect(mockUi.send).toHaveBeenLastCalledWith(IPC.STREAM_STATUS, 1, 'error');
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
    expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, null);
  });

  test('ADD_STREAM when view is loading schedules load via once(did-finish-load)', async () => {
    fakeView.webContents.isLoading.mockReturnValueOnce(true);
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    expect(fakeView.webContents.once).toHaveBeenCalledWith('did-finish-load', expect.any(Function));
    expect(mockWcm.sendToView).not.toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, expect.anything());
  });

  test('REFRESH_STREAM calls startStream', async () => {
    await handlers[IPC.REFRESH_STREAM](ev, 0, 'xqc', 'best');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
  });

  test('SET_QUALITY restarts a stream that plays a single rendition (no multivariant playlist)', async () => {
    await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', '720p60');
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', { lowLatency: false, catchUp: true, minAutoQuality: 'any', quality: '720p60', master: false });
    // streamlink's list stands in for the player's levels; the metadata goes on every start.
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_QUALITIES, 0, ['720p60', '480p']);
    expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_META, 0, { title: 'T', category: 'C' });
  });

  describe('multivariant playlist', () => {
    beforeEach(() => { mockSlm.resolve.mockResolvedValue(withMaster()); });

    test('the player gets the master playlist with the quality; it reports the renditions itself', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'match');
      expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, MASTER, { lowLatency: false, catchUp: true, minAutoQuality: 'any', quality: 'match', master: true });
      expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_META, 0, { title: 'Live!', category: 'Chess' });
      expect(mockUi.send).not.toHaveBeenCalledWith(IPC.STREAM_QUALITIES, expect.anything(), expect.anything());
    });

    test('SET_QUALITY switches in place: no restart, no streamlink run', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      jest.clearAllMocks();
      await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', '480p');
      expect(mockWcm.sendToView.mock.calls).toEqual([[0, IPC.PLAYER_SET_QUALITY, '480p']]);
      expect(mockSlm.resolve).not.toHaveBeenCalled();
      expect(mockWcm.destroyView).not.toHaveBeenCalled();
      // A later refresh restarts at the new quality.
      mockWcm.getSlotByWebContentsId.mockReturnValue(0);
      listeners[IPC.PLAYER_STATUS_REPORT]({ sender: { id: 1 } }, 'network_error');
      await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', 'auto');
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
    });

    test('a different channel, a dead player or a start still loading restarts instead', async () => {
      fakeView.webContents.isLoading.mockReturnValueOnce(true);
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', '480p');
      expect(mockSlm.resolve).toHaveBeenCalledTimes(2);
      await handlers[IPC.SET_QUALITY](ev, 0, 'other', '480p');
      expect(mockSlm.resolve).toHaveBeenCalledTimes(3);
    });

    test('the in-place switch follows a swapped stream', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      await handlers[IPC.SWAP_STREAMS](ev, 0, 2);
      jest.clearAllMocks();
      await handlers[IPC.SET_QUALITY](ev, 2, 'xqc', '720p60');
      expect(mockWcm.sendToView.mock.calls).toEqual([[2, IPC.PLAYER_SET_QUALITY, '720p60']]);
      await handlers[IPC.SET_QUALITY](ev, 0, 'xqc', '720p60');
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
    });

    test('PLAYER_LEVEL_REPORT forwards the rendition on screen; anything but a name is null', () => {
      mockWcm.getSlotByWebContentsId.mockReturnValue(2);
      listeners[IPC.PLAYER_LEVEL_REPORT]({ sender: { id: 5 } }, '720p60');
      listeners[IPC.PLAYER_LEVEL_REPORT]({ sender: { id: 5 } }, 7);
      expect(mockUi.send.mock.calls).toEqual([[IPC.STREAM_LEVEL, 2, '720p60'], [IPC.STREAM_LEVEL, 2, null]]);
      mockUi.send.mockClear();
      mockWcm.getSlotByWebContentsId.mockReturnValue(null);
      listeners[IPC.PLAYER_LEVEL_REPORT]({ sender: { id: 5 } }, '480p');
      expect(mockUi.send).not.toHaveBeenCalled();
    });

    test('PLAYER_FROZEN_REPORT forwards the frozen state and does nothing else', () => {
      mockWcm.getSlotByWebContentsId.mockReturnValue(1);
      listeners[IPC.PLAYER_FROZEN_REPORT]({ sender: { id: 5 } }, true);
      listeners[IPC.PLAYER_FROZEN_REPORT]({ sender: { id: 5 } }, 'yes');
      expect(mockUi.send.mock.calls).toEqual([[IPC.STREAM_FROZEN, 1, true], [IPC.STREAM_FROZEN, 1, false]]);
      expect(mockSlm.resolve).not.toHaveBeenCalled();
      mockUi.send.mockClear();
      mockWcm.getSlotByWebContentsId.mockReturnValue(null);
      listeners[IPC.PLAYER_FROZEN_REPORT]({ sender: { id: 5 } }, true);
      expect(mockUi.send).not.toHaveBeenCalled();
    });

    test('PLAYER_LEVELS_REPORT forwards the renditions, highest first, to the UI', () => {
      mockWcm.getSlotByWebContentsId.mockReturnValue(1);
      listeners[IPC.PLAYER_LEVELS_REPORT]({ sender: { id: 5 } }, ['480p', '1080p60 (source)', 'audio_only', 7, '720p60']);
      expect(mockUi.send).toHaveBeenCalledWith(IPC.STREAM_QUALITIES, 1, ['1080p60', '720p60', '480p']);
      mockUi.send.mockClear();
      listeners[IPC.PLAYER_LEVELS_REPORT]({ sender: { id: 5 } }, ['audio_only']);
      listeners[IPC.PLAYER_LEVELS_REPORT]({ sender: { id: 5 } }, 'nope');
      mockWcm.getSlotByWebContentsId.mockReturnValue(null);
      listeners[IPC.PLAYER_LEVELS_REPORT]({ sender: { id: 5 } }, ['480p']);
      expect(mockUi.send).not.toHaveBeenCalled();
    });
  });

  test('SET_PAUSED with paused=true sends PLAYER_PAUSE', async () => {
    await handlers[IPC.SET_PAUSED](ev, 0, true);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_PAUSE);
  });

  test('SET_PAUSED with paused=false sends PLAYER_RESUME', async () => {
    await handlers[IPC.SET_PAUSED](ev, 0, false);
    expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_RESUME);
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

  describe('SWAP_STREAMS (edit mode reorder)', () => {
    const flush = () => new Promise(r => setImmediate(r));
    const reportDelay = (slot: number, delay: number) => {
      mockWcm.getSlotByWebContentsId.mockReturnValueOnce(slot);
      listeners[IPC.PLAYER_DELAY_REPORT]({ sender: { id: 100 + slot } }, delay);
    };
    const restarts = () => mockWcm.createView.mock.calls.length + mockWcm.destroyView.mock.calls.length
      + mockSlm.resolve.mock.calls.length + mockSlm.killSlot.mock.calls.length;

    async function playing(...slots: [number, string][]) {
      for (const [i, ch] of slots) await handlers[IPC.ADD_STREAM](ev, i, ch, 'best');
      jest.clearAllMocks();
      mockSlm.resolve.mockResolvedValue(single('https://example.com/stream.m3u8'));
      mockWcm.createView.mockReturnValue(fakeView);
    }

    test('moves playing views without restarting either stream or telling the UI', async () => {
      await playing([0, 'a'], [1, 'b'], [2, 'c']);
      await handlers[IPC.SWAP_STREAMS](ev, 0, 2);
      expect(mockWcm.swapViews).toHaveBeenCalledWith(0, 2);
      expect(restarts()).toBe(0);
      expect(mockUi.send).not.toHaveBeenCalled();
      expect(mockWcm.sendToView).not.toHaveBeenCalled();
    });

    test('ignores a swap with itself or with a bad index', async () => {
      await handlers[IPC.SWAP_STREAMS](ev, 1, 1);
      await handlers[IPC.SWAP_STREAMS](ev, -1, 2);
      await handlers[IPC.SWAP_STREAMS](ev, 0.5, 2);
      await handlers[IPC.SWAP_STREAMS](ev, 0, '1');
      expect(mockWcm.swapViews).not.toHaveBeenCalled();
    });

    test('the user\'s pause moves with the stream (edit mode exit keeps it paused there)', async () => {
      await playing([0, 'a'], [1, 'b']);
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      await handlers[IPC.SWAP_STREAMS](ev, 0, 1);
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      expect([...(mockWcm.resumeAll.mock.calls[0][0] as Set<number>)]).toEqual([1]);
    });

    test('the delay behind live moves too: a stale resume reloads the moved stream at its new slot', async () => {
      await playing([0, 'a'], [2, 'c']);
      reportDelay(0, STALE_RESUME_DELAY_S + 5);
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      await handlers[IPC.SWAP_STREAMS](ev, 0, 2);
      await handlers[IPC.SET_PAUSED](ev, 0, false); // stream c: fresh, just resumes
      expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_RESUME);
      expect(mockSlm.resolve).not.toHaveBeenCalled();
      await handlers[IPC.SET_PAUSED](ev, 2, false); // stream a: far behind, reloads
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledWith('a', false, 2);
    });

    test('a start still resolving restarts quietly at its new slot; the playing one is untouched', async () => {
      await playing([1, 'b']);
      let resolveOld: (r: unknown) => void = () => undefined;
      mockSlm.resolve.mockImplementationOnce(() => new Promise(r => { resolveOld = r; }));
      const pending = handlers[IPC.ADD_STREAM](ev, 0, 'a', '720p60');
      jest.clearAllMocks();
      mockWcm.createView.mockReturnValue(fakeView);
      // Not awaited: the assertions below are about what happens before the handler returns.
      handlers[IPC.SWAP_STREAMS](ev, 0, 1);
      // 0: the old run ends; 1: the restart there (which replaces only the moved, still-loading view).
      expect(mockSlm.killSlot.mock.calls).toEqual([[0], [1]]);
      expect(mockSlm.resolve).toHaveBeenCalledWith('a', false, 1);
      expect(mockWcm.destroyView.mock.calls).toEqual([[1]]);
      expect(mockWcm.createView.mock.calls).toEqual([[1]]);
      // Nothing is sent before the renderer has swapped its stores.
      expect(mockUi.send).not.toHaveBeenCalled();
      resolveOld(single('https://example.com/old.m3u8'));
      await pending;
      await flush();
      expect(mockWcm.sendToView).not.toHaveBeenCalledWith(expect.anything(), IPC.PLAYER_LOAD, 'https://example.com/old.m3u8');
      expect(mockWcm.sendToView).toHaveBeenCalledWith(1, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
    });

    test('a player page still loading is restarted too; its old load never goes out', async () => {
      fakeView.webContents.isLoading.mockReturnValueOnce(true);
      await handlers[IPC.ADD_STREAM](ev, 0, 'a', 'best');
      const onLoaded = fakeView.webContents.once.mock.calls[0][1] as () => void;
      mockWcm.sendToView.mockClear();
      await handlers[IPC.SWAP_STREAMS](ev, 0, 3);
      await flush();
      onLoaded();
      expect(mockWcm.sendToView).not.toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, expect.anything());
      expect(mockWcm.sendToView).toHaveBeenCalledWith(3, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
    });

    describe('with timers', () => {
      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['setImmediate'] });
        jest.setSystemTime(1_000_000);
      });
      afterEach(() => jest.useRealTimers());

      test('a pending background retry moves with the dead stream', async () => {
        mockSlm.resolve.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
        await handlers[IPC.ADD_STREAM](ev, 0, 'a', 'best');
        await handlers[IPC.ADD_STREAM](ev, 3, 'd', 'best');
        mockSlm.resolve.mockClear();
        await handlers[IPC.SWAP_STREAMS](ev, 0, 3);
        jest.advanceTimersByTime(10_000);
        await flush();
        expect(mockSlm.resolve.mock.calls).toEqual([['a', false, 3]]);
      });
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

  test('SET_ALWAYS_ON_TOP calls BrowserWindow setAlwaysOnTop and saves the preference', async () => {
    const mockWin = { setAlwaysOnTop: jest.fn() };
    (BrowserWindow.fromWebContents as jest.Mock) = jest.fn().mockReturnValue(mockWin);
    await handlers[IPC.SET_ALWAYS_ON_TOP](ev, true);
    expect(mockWin.setAlwaysOnTop).toHaveBeenCalledWith(true, 'floating');
    expect(mockStore.setAlwaysOnTop).toHaveBeenCalledWith(true);
  });

  describe('PLAYER_FETCH_HLS', () => {
    const sender = { id: 7 };
    const mockGetBuffer = getBuffer as jest.Mock;

    test('returns the body\'s ArrayBuffer (sent once, no extra copy) and the time to first byte', async () => {
      const body = Buffer.from(new Uint8Array([1, 2, 3]).buffer);
      const now = jest.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValueOnce(1040);
      mockGetBuffer.mockImplementationOnce(async (_url: string, opts: { onResponse?: () => void }) => { opts.onResponse?.(); return body; });
      const result = await handlers[IPC.PLAYER_FETCH_HLS]({ sender }, 'https://abc123.j.cloudfront.hls.ttvnw.net/seg.ts', 1);
      now.mockRestore();
      expect(result.data).toBe(body.buffer);
      expect(result.ttfbMs).toBe(40);
      expect(mockGetBuffer).toHaveBeenCalledWith('https://abc123.j.cloudfront.hls.ttvnw.net/seg.ts', expect.objectContaining({
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: expect.any(AbortSignal),
      }));
    });

    test('passes errors (HTTP status, timeout, network) on so hls.js retries', async () => {
      mockGetBuffer.mockRejectedValueOnce(new Error('HTTP 404'));
      await expect(handlers[IPC.PLAYER_FETCH_HLS]({ sender }, 'https://abc123.j.cloudfront.hls.ttvnw.net/seg.ts', 1)).rejects.toThrow('HTTP 404');
    });

    test('PLAYER_ABORT_HLS aborts the matching request only', async () => {
      const signals: AbortSignal[] = [];
      mockGetBuffer.mockImplementation((_url: string, opts: { signal: AbortSignal }) => {
        signals.push(opts.signal);
        return new Promise((_res, rej) => opts.signal.addEventListener('abort', () => rej(new Error('aborted'))));
      });
      const a = handlers[IPC.PLAYER_FETCH_HLS]({ sender }, 'https://video-edge-1.abs.hls.ttvnw.net/a.ts', 1);
      handlers[IPC.PLAYER_FETCH_HLS]({ sender }, 'https://video-edge-1.abs.hls.ttvnw.net/b.ts', 2);
      handlers[IPC.PLAYER_FETCH_HLS]({ sender: { id: 8 } }, 'https://video-edge-1.abs.hls.ttvnw.net/c.ts', 1);
      listeners[IPC.PLAYER_ABORT_HLS]({ sender }, 1);
      await expect(a).rejects.toThrow('aborted');
      expect(signals.map(s => s.aborted)).toEqual([true, false, false]);
      // Settled requests are forgotten: a late abort is a no-op.
      expect(() => listeners[IPC.PLAYER_ABORT_HLS]({ sender }, 1)).not.toThrow();
      mockGetBuffer.mockReset();
    });

    test.each([
      'https://example.com/seg.ts',
      'http://usher.ttvnw.net/x.m3u8',
      'https://127.0.0.1/x',
      'https://localhost:8080/x',
      'file:///etc/passwd',
      'https://ttvnw.net.evil.com/x.m3u8',
    ])('refuses %s without fetching it', async (url) => {
      await expect(handlers[IPC.PLAYER_FETCH_HLS]({ sender }, url, 1)).rejects.toThrow('HLS URL not allowed');
      expect(mockGetBuffer).not.toHaveBeenCalled();
    });

    test('works without a request id (nothing to abort)', async () => {
      mockGetBuffer.mockResolvedValueOnce(Buffer.from('x'));
      await handlers[IPC.PLAYER_FETCH_HLS]({ sender }, 'https://abc123.j.cloudfront.hls.ttvnw.net/seg.ts');
      expect(() => listeners[IPC.PLAYER_ABORT_HLS]({ sender }, undefined)).not.toThrow();
    });
  });

  describe('auth and external links', () => {
    test('AUTH_GET returns only the name and avatar, never the tokens', async () => {
      mockStore.getAuth.mockReturnValueOnce({ twitchToken: 'tok', refreshToken: 'ref', username: 'u', avatar: 'a.png' });
      expect(await handlers[IPC.AUTH_GET](ev)).toEqual({ username: 'u', avatar: 'a.png' });
      expect(await handlers[IPC.AUTH_GET](ev)).toBeNull();
    });

    test('OPEN_EXTERNAL opens https links to the allowed sites', async () => {
      await handlers[IPC.OPEN_EXTERNAL](ev, 'https://www.twitch.tv/activate?device-code=X');
      await handlers[IPC.OPEN_EXTERNAL](ev, 'https://github.com/Firstgoer/StreamSecurityGuard/releases/tag/v1.0.0');
      expect(shell.openExternal).toHaveBeenCalledTimes(2);
    });

    test.each(['file:///Applications/Calculator.app', 'smb://host/share', 'https://evil.example/x', 'http://github.com/x'])(
      'OPEN_EXTERNAL refuses %s', async (url) => {
        expect(await handlers[IPC.OPEN_EXTERNAL](ev, url)).toBe(false);
        expect(shell.openExternal).not.toHaveBeenCalled();
      });
  });

  describe('resuming a long-paused stream reloads it', () => {
    const loads = () => (mockWcm.sendToView as jest.Mock).mock.calls.filter(([, ch]) => ch === IPC.PLAYER_LOAD).length;
    const resumes = (slot: number) => (mockWcm.sendToView as jest.Mock).mock.calls
      .filter(([i, ch]) => i === slot && ch === IPC.PLAYER_RESUME).length;
    const reportDelay = (slot: number, delay: number) => {
      mockWcm.getSlotByWebContentsId.mockReturnValueOnce(slot);
      listeners[IPC.PLAYER_DELAY_REPORT]({ sender: { id: 100 + slot } }, delay);
    };
    const flush = () => new Promise(r => setImmediate(r));

    beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(1_000_000));
    afterEach(() => jest.restoreAllMocks());

    test('a short pause just resumes', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      reportDelay(0, 4);
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_PAUSE);
      (Date.now as jest.Mock).mockReturnValue(1_000_000 + 30_000);
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      expect(resumes(0)).toBe(1);
      expect(loads()).toBe(1);
    });

    test('a reported delay over the limit reloads through the refresh path', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', '720p60');
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      reportDelay(0, STALE_RESUME_DELAY_S + 1);
      mockSlm.resolve.mockClear();
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      await flush();
      expect(resumes(0)).toBe(0);
      expect(mockSlm.resolve).toHaveBeenCalledWith('xqc', false, 0);
      expect(loads()).toBe(2);
    });

    test('pause time counts even when the player stops reporting', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      reportDelay(0, 10);
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      (Date.now as jest.Mock).mockReturnValue(1_000_000 + 51_000); // 10 s + 51 s behind
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      await flush();
      expect(resumes(0)).toBe(0);
      expect(loads()).toBe(2);
    });

    test('a resume without a pause uses the reported delay alone', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      reportDelay(0, 4);
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      expect(resumes(0)).toBe(1);
    });

    test('a slot with no stream just gets the resume message', async () => {
      reportDelay(4, 500);
      await handlers[IPC.SET_PAUSED](ev, 4, false);
      expect(resumes(4)).toBe(1);
    });

    test('a restart forgets the old delay', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      reportDelay(0, 500);
      await handlers[IPC.REFRESH_STREAM](ev, 0, 'xqc', 'best');
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      expect(resumes(0)).toBe(1);
    });

    test('removing a stream or cutting the slot count forgets it', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'a', 'best');
      await handlers[IPC.ADD_STREAM](ev, 1, 'b', 'best');
      reportDelay(0, 500);
      reportDelay(1, 500);
      await handlers[IPC.REMOVE_STREAM](ev, 0);
      await handlers[IPC.SET_SLOT_COUNT](ev, {}, [1]);
      await handlers[IPC.SET_PAUSED](ev, 0, false);
      await handlers[IPC.SET_PAUSED](ev, 1, false);
      expect(loads()).toBe(2);
    });

    test('edit-mode exit reloads stale slots, resumes the rest, keeps user-paused ones paused', async () => {
      for (const [i, ch] of [[0, 'a'], [1, 'b'], [2, 'c']] as const) await handlers[IPC.ADD_STREAM](ev, i, ch, 'best');
      reportDelay(0, 5);
      reportDelay(1, 5);
      reportDelay(2, 5);
      await handlers[IPC.SET_PAUSED](ev, 2, true);
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      reportDelay(1, STALE_RESUME_DELAY_S + 5);
      reportDelay(2, STALE_RESUME_DELAY_S + 5);
      mockSlm.resolve.mockClear();
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      await flush();
      expect([...(mockWcm.resumeAll.mock.calls[0][0] as Set<number>)].sort()).toEqual([1, 2]);
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
      expect(mockSlm.resolve).toHaveBeenCalledWith('b', false, 1);
      // The user-paused slot keeps its pause: resuming it later still sees it as stale.
      await handlers[IPC.SET_PAUSED](ev, 2, false);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledWith('c', false, 2);
    });

    test('a long edit mode counts as a pause; slots that never played are left alone', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'a', 'best');
      await handlers[IPC.ADD_STREAM](ev, 1, 'offline', 'best');
      reportDelay(0, 3);
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      (Date.now as jest.Mock).mockReturnValue(1_000_000 + (STALE_RESUME_DELAY_S + 1) * 1000);
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      await flush();
      expect(loads()).toBe(3); // two starts + the reload of slot 0
      expect([...mockWcm.resumeAll.mock.calls[0][0]]).toEqual([0]);
    });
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

  test('APP_INFO_GET returns the app version and the null status when no source is given', async () => {
    (app as unknown as { getVersion: () => string }).getVersion = jest.fn(() => '1.2.1');
    expect(await handlers[IPC.APP_INFO_GET](ev)).toEqual({ appVersion: '1.2.1', streamlinkStatus: null, updatedTo: null });
  });

  test('APP_INFO_GET reads streamlink\'s current status on every call', async () => {
    (app as unknown as { getVersion: () => string }).getVersion = jest.fn(() => '1.2.1');
    let status: { available: boolean; version?: string; checking?: boolean } | null = null;
    registerIpcHandlers(
      mockUi as unknown as WebContents,
      mockWcm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockSlm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockStore as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockTwitch as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockChat as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      jest.fn(),
      () => status,
    );
    expect((await handlers[IPC.APP_INFO_GET](ev)).streamlinkStatus).toBeNull();
    status = { available: true, version: '7.1.0' };
    expect(await handlers[IPC.APP_INFO_GET](ev)).toEqual({ appVersion: '1.2.1', streamlinkStatus: { available: true, version: '7.1.0' }, updatedTo: null });
  });

  test('APP_INFO_GET reports the version the app was just updated to', async () => {
    (app as unknown as { getVersion: () => string }).getVersion = jest.fn(() => '1.2.3');
    registerIpcHandlers(
      mockUi as unknown as WebContents,
      mockWcm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockSlm as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockStore as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockTwitch as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      mockChat as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      jest.fn(),
      () => null,
      () => '1.2.3',
    );
    expect((await handlers[IPC.APP_INFO_GET](ev)).updatedTo).toBe('1.2.3');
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

  test('concurrent ADD_STREAM: second call wins — first call suppressed after resolve resolves', async () => {
    // Arrange: first call's resolve is slow (deferred), second call resolves immediately
    let resolveFirst!: (r: unknown) => void;
    const firstHlsPromise = new Promise<unknown>(res => { resolveFirst = res; });
    mockSlm.resolve
      .mockReturnValueOnce(firstHlsPromise)             // first call hangs
      .mockResolvedValueOnce(single('https://example.com/second.m3u8')); // second call fast

    const first  = handlers[IPC.ADD_STREAM](ev, 0, 'ch1', 'best');
    const second = handlers[IPC.ADD_STREAM](ev, 0, 'ch2', 'best');
    await second; // second completes before first

    // Now let the first call's resolve resolve
    resolveFirst(single('https://example.com/first.m3u8'));
    await first;

    // sendToView should only have been called once (for the second/winning call)
    const playerLoadCalls = (mockWcm.sendToView as jest.Mock).mock.calls.filter(
      ([, channel]) => channel === IPC.PLAYER_LOAD
    );
    expect(playerLoadCalls).toHaveLength(1);
    expect(playerLoadCalls[0][2]).toBe('https://example.com/second.m3u8');
  });

  test('REMOVE_STREAM during ADD_STREAM suppresses inflight sendToView', async () => {
    let resolveHls!: (r: unknown) => void;
    mockSlm.resolve.mockReturnValueOnce(new Promise<unknown>(res => { resolveHls = res; }));

    const add = handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    await handlers[IPC.REMOVE_STREAM](ev, 0);

    resolveHls(single('https://example.com/stream.m3u8'));
    await add;

    const playerLoadCalls = (mockWcm.sendToView as jest.Mock).mock.calls.filter(
      ([, channel]) => channel === IPC.PLAYER_LOAD
    );
    expect(playerLoadCalls).toHaveLength(0);
  });

  test('ADD_STREAM stale gen in catch block returns early without sending status', async () => {
    let rejectFirst!: (err: Error) => void;
    mockSlm.resolve
      .mockReturnValueOnce(new Promise<unknown>((_, rej) => { rejectFirst = rej; }))
      .mockResolvedValueOnce(single('https://example.com/second.m3u8'));

    const first = handlers[IPC.ADD_STREAM](ev, 0, 'ch1', 'best');
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch2', 'best');

    (mockUi.send as jest.Mock).mockClear();
    rejectFirst(new Error('STREAM_OFFLINE'));
    await first;

    // Stale gen → early return → no status sent for the error
    expect(mockUi.send).not.toHaveBeenCalledWith(IPC.STREAM_STATUS, 0, 'offline');
  });

  test('SET_SLOT_COUNT increments existing generation counter (non-zero start)', async () => {
    // First call to ADD_STREAM sets generation for slot 0 to 1
    await handlers[IPC.ADD_STREAM](ev, 0, 'ch', 'best');
    // Now SET_SLOT_COUNT for slot 0 should increment from 1 → 2 (covers left branch of ?? 0)
    await handlers[IPC.SET_SLOT_COUNT](ev, {}, [0]);
    expect(mockSlm.killSlot).toHaveBeenCalledWith(0);
  });

  describe('background retry of dead tiles', () => {
    const flush = () => new Promise(r => setImmediate(r));
    const retrySends = (slot: number) => mockUi.send.mock.calls
      .filter(([ch, i]) => ch === IPC.STREAM_RETRY && i === slot).map(([, , at]) => at);
    const statusSends = (slot: number) => mockUi.send.mock.calls
      .filter(([ch, i]) => ch === IPC.STREAM_STATUS && i === slot).map(([, , st]) => st);
    const report = (slot: number, status: string) => {
      mockWcm.getSlotByWebContentsId.mockReturnValueOnce(slot);
      listeners[IPC.PLAYER_STATUS_REPORT]({ sender: { id: 100 + slot } }, status);
    };

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['setImmediate'] });
      jest.setSystemTime(1_000_000);
    });
    afterEach(() => jest.useRealTimers());

    test('a player network error retries after 10 s quietly through the refresh path', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', '720p60');
      report(0, 'network_error');
      expect(retrySends(0)).toEqual([1_010_000]);
      mockSlm.resolve.mockClear();
      mockUi.send.mockClear();
      jest.advanceTimersByTime(10_000);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledWith('xqc', false, 0);
      expect(retrySends(0)).toEqual([null]);
      // The tile keeps its dead status while the background check runs.
      expect(statusSends(0)).toEqual([]);
    });

    test('an unauthorized answer on a retry is a plain error and ends the retries', async () => {
      mockSlm.resolve.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      expect(retrySends(0)).toEqual([1_010_000]);
      mockSlm.resolve.mockRejectedValueOnce(new Error('UNAUTHORIZED'));
      jest.advanceTimersByTime(10_000);
      await flush();
      expect(statusSends(0).at(-1)).toBe('error');
      expect(mockTwitch.validateAndRefresh).not.toHaveBeenCalled();
      mockSlm.resolve.mockClear();
      jest.advanceTimersByTime(10 * 60_000);
      await flush();
      expect(mockSlm.resolve).not.toHaveBeenCalled();
    });

    test('a start whose streamlink run was cancelled says nothing and schedules nothing', async () => {
      mockSlm.resolve.mockRejectedValueOnce(new Error('CANCELLED'));
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      expect(statusSends(0)).toEqual(['loading']);
      expect(retrySends(0)).toEqual([]);
      mockSlm.resolve.mockClear();
      jest.advanceTimersByTime(10 * 60_000);
      await flush();
      expect(mockSlm.resolve).not.toHaveBeenCalled();
    });

    test('streamlink saying offline schedules a check in 5 minutes', async () => {
      mockSlm.resolve.mockRejectedValueOnce(new Error('STREAM_OFFLINE'));
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      expect(statusSends(0)).toEqual(['loading', 'offline']);
      expect(retrySends(0)).toEqual([1_000_000 + 5 * 60_000]);
      mockSlm.resolve.mockRejectedValueOnce(new Error('STREAM_OFFLINE'));
      jest.advanceTimersByTime(5 * 60_000);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledTimes(2);
      // Still offline: the next check is scheduled.
      expect(retrySends(0).at(-1)).toBe(Date.now() + 5 * 60_000);
    });

    test('streamlink network errors back off; only a minute of playing resets it', async () => {
      mockSlm.resolve.mockRejectedValue(new Error('NETWORK_ERROR'));
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      jest.advanceTimersByTime(10_000);
      await flush();
      expect(retrySends(0).at(-1)).toBe(Date.now() + 20_000);
      mockSlm.resolve.mockResolvedValue(single('https://example.com/stream.m3u8'));
      jest.advanceTimersByTime(20_000);
      await flush();
      // Plays briefly, then dies: the backoff carries on.
      report(0, 'playing');
      jest.advanceTimersByTime(59_000);
      report(0, 'network_error');
      expect(retrySends(0).at(-1)).toBe(Date.now() + 40_000);
      jest.advanceTimersByTime(40_000);
      await flush();
      // Plays for a full minute: the next failure starts again at 10 s.
      report(0, 'playing');
      jest.advanceTimersByTime(60_000);
      report(0, 'network_error');
      expect(retrySends(0).at(-1)).toBe(Date.now() + 10_000);
    });

    test('removing the stream, a manual refresh or a slot-count cut cancels the retry', async () => {
      for (const i of [0, 1, 2]) await handlers[IPC.ADD_STREAM](ev, i, 'c' + i, 'best');
      for (const i of [0, 1, 2]) report(i, 'network_error');
      await handlers[IPC.REMOVE_STREAM](ev, 0);
      await handlers[IPC.SET_SLOT_COUNT](ev, {}, [1]);
      mockSlm.resolve.mockClear();
      await handlers[IPC.REFRESH_STREAM](ev, 2, 'c2', 'best');
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(60_000);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
    });

    test('a paused slot whose player dies is unpaused and retried', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      await handlers[IPC.SET_PAUSED](ev, 0, true);
      report(0, 'network_error');
      expect(retrySends(0).at(-1)).toBe(Date.now() + 10_000);
      mockSlm.resolve.mockClear();
      mockWcm.sendToView.mockClear();
      jest.advanceTimersByTime(10_000);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
      expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
      // No longer user-paused: leaving edit mode resumes it like any other slot.
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      expect(mockWcm.resumeAll).toHaveBeenLastCalledWith(new Set());
    });

    describe('paused slots are checked once a minute', () => {
      const pauseXqc = async () => {
        await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', '720p60');
        await handlers[IPC.SET_PAUSED](ev, 0, true);
        mockSlm.resolve.mockClear();
        mockWcm.sendToView.mockClear();
        mockWcm.destroyView.mockClear();
        mockUi.send.mockClear();
      };

      test('still live: left paused, untouched', async () => {
        await pauseXqc();
        jest.advanceTimersByTime(59_999);
        await flush();
        expect(mockSlm.resolve).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        await flush();
        expect(mockSlm.resolve).toHaveBeenCalledWith('xqc', false);
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockSlm.resolve).toHaveBeenCalledTimes(2);
        expect(mockWcm.sendToView).not.toHaveBeenCalled();
        expect(mockWcm.destroyView).not.toHaveBeenCalled();
        expect(mockUi.send).not.toHaveBeenCalled();
      });

      test('a network error during the check leaves it paused', async () => {
        await pauseXqc();
        mockSlm.resolve.mockRejectedValueOnce(new Error('NETWORK_ERROR'));
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockUi.send).not.toHaveBeenCalled();
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockSlm.resolve).toHaveBeenCalledTimes(2);
      });

      test('gone offline: marked offline, unpaused, and started when live again', async () => {
        await pauseXqc();
        mockSlm.resolve.mockRejectedValueOnce(new Error('STREAM_OFFLINE'));
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockWcm.destroyView).toHaveBeenCalledWith(0);
        expect(statusSends(0)).toEqual(['offline']);
        expect(retrySends(0)).toEqual([Date.now() + 5 * 60_000]);
        // No more minute checks; the 5-minute offline check restarts it.
        jest.advanceTimersByTime(5 * 60_000 - 1);
        await flush();
        expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
        jest.advanceTimersByTime(1);
        await flush();
        expect(mockSlm.resolve).toHaveBeenCalledTimes(2);
        expect(mockWcm.sendToView).toHaveBeenCalledWith(0, IPC.PLAYER_LOAD, 'https://example.com/stream.m3u8', expect.objectContaining({ lowLatency: false, catchUp: true }));
      });

      test('resume, refresh, removal and a slot-count cut stop the checks', async () => {
        for (const i of [0, 1, 2, 3]) {
          await handlers[IPC.ADD_STREAM](ev, i, 'c' + i, 'best');
          await handlers[IPC.SET_PAUSED](ev, i, true);
        }
        await handlers[IPC.SET_PAUSED](ev, 0, false);
        await handlers[IPC.REFRESH_STREAM](ev, 1, 'c1', 'best');
        await handlers[IPC.REMOVE_STREAM](ev, 2);
        await handlers[IPC.SET_SLOT_COUNT](ev, {}, [3]);
        mockSlm.resolve.mockClear();
        jest.advanceTimersByTime(5 * 60_000);
        await flush();
        expect(mockSlm.resolve).not.toHaveBeenCalled();
      });

      test('a check result after the slot was resumed is ignored', async () => {
        await pauseXqc();
        let reject!: (e: Error) => void;
        mockSlm.resolve.mockReturnValueOnce(new Promise((_r, rj) => { reject = rj; }));
        jest.advanceTimersByTime(60_000);
        await handlers[IPC.SET_PAUSED](ev, 0, false);
        reject(new Error('STREAM_OFFLINE'));
        await flush();
        expect(statusSends(0)).toEqual([]);
        expect(mockWcm.destroyView).not.toHaveBeenCalled();
      });

      test('no checks in edit mode', async () => {
        await pauseXqc();
        await handlers[IPC.ENTER_EDIT_MODE](ev);
        jest.advanceTimersByTime(3 * 60_000);
        await flush();
        expect(mockSlm.resolve).not.toHaveBeenCalled();
      });

      test('pausing an empty slot starts no check', async () => {
        await handlers[IPC.SET_PAUSED](ev, 5, true);
        jest.advanceTimersByTime(60_000);
        await flush();
        expect(mockSlm.resolve).not.toHaveBeenCalled();
      });
    });

    test('a retry due in edit mode waits until edit mode ends', async () => {
      await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
      report(0, 'network_error');
      await handlers[IPC.ENTER_EDIT_MODE](ev);
      mockSlm.resolve.mockClear();
      jest.advanceTimersByTime(30_000);
      await flush();
      expect(mockSlm.resolve).not.toHaveBeenCalled();
      await handlers[IPC.EXIT_EDIT_MODE](ev);
      jest.advanceTimersByTime(10_000);
      await flush();
      expect(mockSlm.resolve).toHaveBeenCalledTimes(1);
    });
  });

  test('ADD_STREAM remembers the channel as recently added; RECENT_CHANNELS_GET returns the list', async () => {
    await handlers[IPC.ADD_STREAM](ev, 0, 'xqc', 'best');
    expect(mockStore.addRecentChannel).toHaveBeenCalledWith('xqc');
    expect(await handlers[IPC.RECENT_CHANNELS_GET](ev)).toEqual(['shroud']);
  });

  test('SET_CHAT_PANEL_WIDTH saves the width; CHAT_POPOUT opens the pop-out', async () => {
    await handlers[IPC.SET_CHAT_PANEL_WIDTH](ev, 420);
    expect(mockStore.setChatPanelWidth).toHaveBeenCalledWith(420);
    await handlers[IPC.CHAT_POPOUT](ev, 'xqc');
    expect(mockChat.popOut).toHaveBeenCalledWith('xqc');
  });

  test('SET_WINDOW_TITLE sets the window title (capped; empty falls back to the app name; non-strings ignored)', async () => {
    const mockWin = { setTitle: jest.fn() };
    (BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(mockWin);
    await handlers[IPC.SET_WINDOW_TITLE](ev, 'shroud — 6 live');
    expect(mockWin.setTitle).toHaveBeenLastCalledWith('shroud — 6 live');
    await handlers[IPC.SET_WINDOW_TITLE](ev, 'x'.repeat(300));
    expect(mockWin.setTitle.mock.calls.at(-1)![0]).toHaveLength(200);
    await handlers[IPC.SET_WINDOW_TITLE](ev, '');
    expect(mockWin.setTitle).toHaveBeenLastCalledWith('StreamSecurityGuard');
    mockWin.setTitle.mockClear();
    await handlers[IPC.SET_WINDOW_TITLE](ev, 42);
    expect(mockWin.setTitle).not.toHaveBeenCalled();
    (BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(null);
    expect(() => handlers[IPC.SET_WINDOW_TITLE](ev, 'a')).not.toThrow();
  });

  test('SET_ALWAYS_ON_TOP does not throw when BrowserWindow.fromWebContents returns null', () => {
    (BrowserWindow.fromWebContents as jest.Mock).mockReturnValue(null);
    expect(() => handlers[IPC.SET_ALWAYS_ON_TOP](ev, true)).not.toThrow();
  });
});
