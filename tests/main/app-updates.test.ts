jest.mock('../../src/main/update-checker', () => ({
  ...jest.requireActual('../../src/main/update-checker'),
  fetchLatestRelease: jest.fn(),
}));

import { ipcMain } from 'electron';
import { AppUpdates, INSTALL_DELAY_MS, Updater } from '../../src/main/app-updates';
import { fetchLatestRelease, UPDATE_CHECK_INTERVAL_MS } from '../../src/main/update-checker';
import { IPC } from '../../src/shared/ipc-channels';
import type { StreamlinkUpdateCheck } from '../../src/shared/types';

const mockFetch = fetchLatestRelease as jest.MockedFunction<typeof fetchLatestRelease>;

type Handler = (...args: unknown[]) => void;

/** A fake electron-updater autoUpdater: records listeners so tests can fire its events. */
function fakeUpdater() {
  const listeners: Record<string, Handler> = {};
  const u = {
    logger: undefined as unknown,
    autoDownload: false,
    autoInstallOnAppQuit: false,
    autoRunAppAfterInstall: false,
    setFeedURL: jest.fn(),
    on: jest.fn((event: string, cb: Handler): void => { listeners[event] = cb; }),
    checkForUpdates: jest.fn().mockResolvedValue({ isUpdateAvailable: false, updateInfo: { version: '1.2.2' } }),
    quitAndInstall: jest.fn(),
    emit: (event: string, ...args: unknown[]) => listeners[event](...args),
  };
  return u;
}

function setup(opts: { updater?: ReturnType<typeof fakeUpdater> | null; streamlink?: () => Promise<StreamlinkUpdateCheck> } = {}) {
  const ui = { send: jest.fn() };
  const updater = opts.updater === undefined ? fakeUpdater() : opts.updater;
  const updates = new AppUpdates(ui as never, {
    currentVersion: '1.2.2',
    updater: updater as unknown as Updater | null,
    checkStreamlink: opts.streamlink ?? (() => Promise.resolve('upToDate')),
    logger: 'log',
  });
  return { ui, updater, updates };
}

describe('AppUpdates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  });
  afterEach(() => { jest.useRealTimers(); });

  describe('background updater (packaged Windows build)', () => {
    it('downloads in the background, installs on quit and checks now and every 30 minutes', () => {
      const { updater, updates } = setup();
      const setSpy = jest.spyOn(global, 'setInterval');
      updates.start();
      expect(updater!.autoDownload).toBe(true);
      expect(updater!.autoInstallOnAppQuit).toBe(true);
      expect(updater!.autoRunAppAfterInstall).toBe(true);
      expect(updater!.logger).toBe('log');
      expect(updater!.setFeedURL).toHaveBeenCalledWith({ provider: 'github', owner: 'Firstgoer', repo: 'StreamSecurityGuard' });
      expect(updater!.checkForUpdates).toHaveBeenCalledTimes(1);
      expect(setSpy).toHaveBeenCalledWith(expect.any(Function), UPDATE_CHECK_INTERVAL_MS);
    });

    it('runs the periodic check on the interval', async () => {
      const { updater, updates } = setup();
      updates.start();
      await Promise.resolve(); await Promise.resolve();
      jest.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
      expect(updater!.checkForUpdates).toHaveBeenCalledTimes(2);
    });

    it('a missing logger turns electron-updater logging off', () => {
      const updater = fakeUpdater();
      new AppUpdates({ send: jest.fn() } as never, {
        currentVersion: '1.2.2', updater: updater as unknown as Updater, checkStreamlink: () => Promise.resolve('unknown'),
      }).start();
      expect(updater.logger).toBeNull();
    });

    it('forwards update-available, download-progress, update-downloaded and error to the UI', () => {
      const { ui, updater, updates } = setup();
      updates.start();
      updater!.emit('update-available', { version: '1.3.0' });
      expect(ui.send).toHaveBeenCalledWith(IPC.UPDATE_AVAILABLE, {
        app: { latestVersion: '1.3.0', releaseUrl: 'https://github.com/Firstgoer/StreamSecurityGuard/releases/tag/v1.3.0' },
      });
      updater!.emit('download-progress', { percent: 41.6 });
      expect(ui.send).toHaveBeenCalledWith(IPC.UPDATE_PROGRESS, 42);
      expect(updates.downloaded).toBe(false);
      updater!.emit('update-downloaded', { version: '1.3.0' });
      expect(ui.send).toHaveBeenCalledWith(IPC.UPDATE_READY);
      expect(updates.downloaded).toBe(true);
      updater!.emit('error', new Error('offline'));
      expect(ui.send).toHaveBeenCalledWith(IPC.UPDATE_FAILED);
    });

    it('survives a closed renderer', () => {
      const { ui, updater, updates } = setup();
      ui.send.mockImplementation(() => { throw new Error('Object has been destroyed'); });
      updates.start();
      expect(() => updater!.emit('download-progress', { percent: 5 })).not.toThrow();
    });
  });

  describe('manual check', () => {
    it('reports up to date when neither the app nor streamlink has an update', async () => {
      const { updates } = setup();
      await expect(updates.check()).resolves.toEqual({ app: { state: 'upToDate' }, streamlink: 'upToDate' });
    });

    it('reports a found update as downloading (the progress then comes from the pushes)', async () => {
      const { updater, updates } = setup();
      updater!.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: '1.3.0' } });
      updates.start();
      await expect(updates.check()).resolves.toEqual({ app: { state: 'downloading', version: '1.3.0', percent: 0 }, streamlink: 'upToDate' });
    });

    it('does not check again while an update downloads or is ready', async () => {
      const { updater, updates } = setup();
      updates.start();
      await Promise.resolve(); await Promise.resolve();
      updater!.checkForUpdates.mockClear();
      updater!.emit('update-available', { version: '1.3.0' });
      updater!.emit('download-progress', { percent: 60 });
      expect((await updates.check()).app).toEqual({ state: 'downloading', version: '1.3.0', percent: 60 });
      updater!.emit('update-downloaded', { version: '1.3.0' });
      expect((await updates.check()).app).toEqual({ state: 'ready', version: '1.3.0' });
      expect(updater!.checkForUpdates).not.toHaveBeenCalled();
    });

    it('falls back to the version from update-available when update-downloaded has none', async () => {
      const { updater, updates } = setup();
      updates.start();
      await Promise.resolve(); await Promise.resolve();
      updater!.emit('update-available', { version: '1.3.0' });
      updater!.emit('update-downloaded', {});
      expect((await updates.check()).app).toEqual({ state: 'ready', version: '1.3.0' });
    });

    it('checks again after a failed download instead of reporting "downloading" forever', async () => {
      const { updater, updates } = setup();
      updates.start();
      await Promise.resolve(); await Promise.resolve();
      updater!.emit('update-available', { version: '1.3.0' });
      updater!.emit('error', new Error('download failed'));
      updater!.checkForUpdates.mockClear();
      await updates.check();
      expect(updater!.checkForUpdates).toHaveBeenCalledTimes(1);
    });

    it('reports a failed check (offline) as failed', async () => {
      const { updater, updates } = setup();
      updater!.checkForUpdates.mockRejectedValue(new Error('net::ERR_INTERNET_DISCONNECTED'));
      expect((await updates.check()).app).toEqual({ state: 'failed' });
    });

    it('reports an inactive updater (null result) as failed', async () => {
      const { updater, updates } = setup();
      updater!.checkForUpdates.mockResolvedValue(null);
      expect((await updates.check()).app).toEqual({ state: 'failed' });
    });

    it('passes streamlink\'s result through, and a rejected streamlink check as failed', async () => {
      expect((await setup({ streamlink: () => Promise.resolve('available') }).updates.check()).streamlink).toBe('available');
      expect((await setup({ streamlink: () => Promise.reject(new Error('x')) }).updates.check()).streamlink).toBe('failed');
    });

    it('shares a check that is already running (manual and periodic never run twice at once)', async () => {
      let resolve!: (v: { isUpdateAvailable: boolean; updateInfo: { version: string } }) => void;
      const streamlink = jest.fn(() => Promise.resolve<StreamlinkUpdateCheck>('upToDate'));
      const { updater, updates } = setup({ streamlink });
      updater!.checkForUpdates.mockReturnValue(new Promise(r => { resolve = r; }));
      updates.start(); // the periodic check is running
      const a = updates.check();
      const b = updates.check();
      expect(b).toBe(a);
      resolve({ isUpdateAvailable: false, updateInfo: { version: '1.2.2' } });
      await a;
      expect(updater!.checkForUpdates).toHaveBeenCalledTimes(1);
      expect(streamlink).toHaveBeenCalledTimes(1);
    });
  });

  describe('builds without the auto-updater (macOS, Linux, dev)', () => {
    it('start does nothing (streamlink has its own periodic check)', () => {
      const setSpy = jest.spyOn(global, 'setInterval');
      setup({ updater: null }).updates.start();
      expect(setSpy).not.toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('compares with the latest GitHub release and links to a newer one', async () => {
      mockFetch.mockResolvedValue({ tag_name: 'v1.3.0', html_url: 'https://github.com/Firstgoer/StreamSecurityGuard/releases/tag/v1.3.0' });
      const { ui, updates } = setup({ updater: null });
      expect((await updates.check()).app).toEqual({
        state: 'available', version: '1.3.0', releaseUrl: 'https://github.com/Firstgoer/StreamSecurityGuard/releases/tag/v1.3.0',
      });
      expect(mockFetch).toHaveBeenCalledWith('Firstgoer/StreamSecurityGuard');
      // No push: the top bar's download states are for the auto-updater only.
      expect(ui.send).not.toHaveBeenCalled();
    });

    it('is up to date when the latest release is not newer', async () => {
      mockFetch.mockResolvedValue({ tag_name: 'v1.2.2', html_url: 'u' });
      expect((await setup({ updater: null }).updates.check()).app).toEqual({ state: 'upToDate' });
    });

    it('fails when GitHub cannot be reached', async () => {
      mockFetch.mockResolvedValue(null);
      expect((await setup({ updater: null }).updates.check()).app).toEqual({ state: 'failed' });
    });

    it('install does nothing', () => {
      const { updates } = setup({ updater: null });
      expect(updates.install()).toBe(false);
    });
  });

  describe('install ("Restart to update")', () => {
    it('does nothing before an update has downloaded', () => {
      const { updater, updates } = setup();
      updates.start();
      expect(updates.install()).toBe(false);
      jest.advanceTimersByTime(INSTALL_DELAY_MS);
      expect(updater!.quitAndInstall).not.toHaveBeenCalled();
    });

    it('quits after a short beat and runs the installer visibly, reopening the app', () => {
      const { updater, updates } = setup();
      updates.start();
      updater!.emit('update-downloaded', { version: '1.3.0' });
      expect(updates.install()).toBe(true);
      // The "Installing update" card is up meanwhile.
      jest.advanceTimersByTime(INSTALL_DELAY_MS - 1);
      expect(updater!.quitAndInstall).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(updater!.quitAndInstall).toHaveBeenCalledWith(false, true);
    });

    it('a second click does not start a second install; a failed one can be retried', () => {
      const { updater, updates } = setup();
      updates.start();
      updater!.emit('update-downloaded', { version: '1.3.0' });
      updates.install();
      expect(updates.install()).toBe(true);
      jest.advanceTimersByTime(INSTALL_DELAY_MS);
      expect(updater!.quitAndInstall).toHaveBeenCalledTimes(1);
      updater!.emit('error', new Error('installer missing'));
      updates.install();
      jest.advanceTimersByTime(INSTALL_DELAY_MS);
      expect(updater!.quitAndInstall).toHaveBeenCalledTimes(2);
    });
  });

  it('registers CHECK_FOR_UPDATES and INSTALL_UPDATE', async () => {
    const handlers: Record<string, Handler> = {};
    (ipcMain.handle as jest.Mock).mockImplementation((ch: string, fn: Handler) => { handlers[ch] = fn; });
    const { updater, updates } = setup();
    updates.registerIpc();
    await expect(handlers[IPC.CHECK_FOR_UPDATES]()).resolves.toEqual({ app: { state: 'upToDate' }, streamlink: 'upToDate' });
    expect(handlers[IPC.INSTALL_UPDATE]()).toBe(false);
    updates.start();
    updater!.emit('update-downloaded', { version: '1.3.0' });
    expect(handlers[IPC.INSTALL_UPDATE]()).toBe(true);
  });
});
