import { uiStore } from '../store/ui-store';
import type { UpdateCheckResult } from '../../shared/types';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

const FAILED: UpdateCheckResult = { app: { state: 'failed' }, streamlink: 'failed' };

/**
 * Settings > About "Check for updates": the app and streamlink, now. Main shares a check that
 * is already running; a second click while this one runs does nothing.
 */
export async function checkForUpdates(): Promise<void> {
  const { manualUpdateCheck, setManualUpdateCheck, updateFailed, setUpdateFailed } = uiStore.getState();
  if (manualUpdateCheck?.status === 'checking') return;
  // A failed download is retried by this check: drop the old failure.
  if (updateFailed) setUpdateFailed(false);
  setManualUpdateCheck({ status: 'checking' });
  let result: UpdateCheckResult;
  try {
    result = await window.electronAPI.checkForUpdates();
  } catch {
    result = FAILED;
  }
  uiStore.getState().setManualUpdateCheck({ status: 'done', result });
}

/**
 * "Restart to update" (top bar, Settings > About, hardware acceleration's "Restart now" with an
 * update ready): shows the installing card, then main quits after a short beat, installs and
 * reopens the app. Only ever runs on the user's click.
 */
export async function installUpdate(): Promise<void> {
  const { installingUpdate, updateInfo, setInstallingUpdate } = uiStore.getState();
  if (installingUpdate !== null) return;
  setInstallingUpdate(updateInfo?.app?.latestVersion ?? '');
  const started = await window.electronAPI.installUpdate().catch(() => false);
  // Nothing downloaded after all (should not happen): take the card down again.
  if (!started) uiStore.getState().setInstallingUpdate(null);
}
