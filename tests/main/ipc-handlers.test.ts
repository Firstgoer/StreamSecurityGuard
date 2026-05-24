import { ipcMain } from 'electron';
import { registerIpcHandlers } from '../../src/main/ipc-handlers';
import { IPC } from '../../src/shared/ipc-channels';
import type { WebContents } from 'electron';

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
  startLoginFlow:     jest.fn().mockResolvedValue(undefined),
  getFollowingAll:    jest.fn().mockResolvedValue({ live: [], offline: [] }),
  getStreamInfo:      jest.fn().mockResolvedValue(null),
  stopFollowingPoll:  jest.fn(),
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

  test('AUTH_LOGOUT calls twitch.stopFollowingPoll before clearing auth', async () => {
    await handlers[IPC.AUTH_LOGOUT](ev);
    expect(mockTwitch.stopFollowingPoll).toHaveBeenCalledTimes(1);
    expect(mockStore.setAuth).toHaveBeenCalledWith(null);
    expect(mockSlm.setToken).toHaveBeenCalledWith('');
    expect(mockUi.send).toHaveBeenCalledWith(IPC.AUTH_CHANGED, null);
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
});
