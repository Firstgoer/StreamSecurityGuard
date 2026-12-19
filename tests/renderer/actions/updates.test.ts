/**
 * @jest-environment jsdom
 */
import { mockElectronAPI } from '../../__mocks__/window-electron-api';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { checkForUpdates, installUpdate } from '../../../src/renderer/actions/updates';

beforeEach(() => {
  (window as any).electronAPI = mockElectronAPI; // eslint-disable-line @typescript-eslint/no-explicit-any
  jest.clearAllMocks();
  uiStore.setState({ manualUpdateCheck: null, installingUpdate: null, updateInfo: null, updateFailed: false, updateProgress: null });
});

describe('checkForUpdates', () => {
  it('shows checking, then stores the result', async () => {
    const result = { app: { state: 'upToDate' as const }, streamlink: 'available' as const };
    mockElectronAPI.checkForUpdates.mockResolvedValueOnce(result);
    const done = checkForUpdates();
    expect(uiStore.getState().manualUpdateCheck).toEqual({ status: 'checking' });
    await done;
    expect(uiStore.getState().manualUpdateCheck).toEqual({ status: 'done', result });
  });

  it('a second click while checking does not start another check', async () => {
    const first = checkForUpdates();
    await checkForUpdates();
    await first;
    expect(mockElectronAPI.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it('reports a rejected check as failed', async () => {
    mockElectronAPI.checkForUpdates.mockRejectedValueOnce(new Error('ipc'));
    await checkForUpdates();
    expect(uiStore.getState().manualUpdateCheck).toEqual({ status: 'done', result: { app: { state: 'failed' }, streamlink: 'failed' } });
  });

  it('drops an old download failure (the check retries the download)', async () => {
    uiStore.setState({ updateFailed: true });
    await checkForUpdates();
    expect(uiStore.getState().updateFailed).toBe(false);
  });
});

describe('installUpdate', () => {
  it('shows the installing card with the version and asks main to install', async () => {
    uiStore.setState({ updateInfo: { app: { latestVersion: '1.3.0', releaseUrl: 'u' } } });
    await installUpdate();
    expect(uiStore.getState().installingUpdate).toBe('1.3.0');
    expect(mockElectronAPI.installUpdate).toHaveBeenCalledTimes(1);
  });

  it('shows the card without a version when it is not known', async () => {
    await installUpdate();
    expect(uiStore.getState().installingUpdate).toBe('');
  });

  it('only once', async () => {
    await installUpdate();
    await installUpdate();
    expect(mockElectronAPI.installUpdate).toHaveBeenCalledTimes(1);
  });

  it('takes the card down when main has nothing to install or the call fails', async () => {
    mockElectronAPI.installUpdate.mockResolvedValueOnce(false);
    await installUpdate();
    expect(uiStore.getState().installingUpdate).toBeNull();
    mockElectronAPI.installUpdate.mockRejectedValueOnce(new Error('ipc'));
    await installUpdate();
    expect(uiStore.getState().installingUpdate).toBeNull();
  });
});
