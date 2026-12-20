import React, { useEffect, useRef } from 'react';
import { ExternalLink, RotateCw } from 'lucide-react';
import type { ManualUpdateCheck } from '../store/ui-store';
import type { AvailableUpdates } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';
import { checkForUpdates, installUpdate } from '../actions/updates';
import { Button, color, fontSize } from './ui';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** The one update state Settings > About shows next to "Check for updates". */
export type UpdateStatusView =
  | { kind: 'checking' }
  | { kind: 'ready'; version: string }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'failed' }
  | { kind: 'available'; version: string; releaseUrl: string }
  | { kind: 'streamlink' }
  | { kind: 'upToDate' };

interface StatusInput {
  manualUpdateCheck: ManualUpdateCheck | null;
  updateInfo: AvailableUpdates | null;
  updateReady: boolean;
  updateProgress: number | null;
  updateFailed: boolean;
}

/**
 * A downloaded or downloading app update shows even without a manual check (the background
 * check found it); everything else only answers a manual check. Null: nothing to show.
 */
export function updateStatus(s: StatusInput): UpdateStatusView | null {
  if (s.manualUpdateCheck?.status === 'checking') return { kind: 'checking' };
  const pushedVersion = s.updateInfo?.app?.latestVersion;
  const result = s.manualUpdateCheck?.result;
  if (s.updateReady) {
    return { kind: 'ready', version: pushedVersion ?? (result?.app.state === 'ready' ? result.app.version : '') };
  }
  if (s.updateProgress !== null && pushedVersion) return { kind: 'downloading', version: pushedVersion, percent: s.updateProgress };
  if (!result) return null;
  const { app, streamlink } = result;
  if (app.state === 'ready') return { kind: 'ready', version: app.version };
  if (app.state === 'downloading') {
    return s.updateFailed ? { kind: 'failed' } : { kind: 'downloading', version: app.version, percent: app.percent };
  }
  if (app.state === 'failed' || streamlink === 'failed') return { kind: 'failed' };
  if (app.state === 'available') return { kind: 'available', version: app.version, releaseUrl: app.releaseUrl };
  if (streamlink === 'available' || streamlink === 'updating') return { kind: 'streamlink' };
  return { kind: 'upToDate' };
}

/** True when the status already says everything About's "v… available" app link would. */
export function coversAppUpdate(status: UpdateStatusView | null): boolean {
  return status?.kind === 'ready' || status?.kind === 'downloading' || status?.kind === 'available';
}

/** Settings > About: the "Check for updates" button and its result, one state at a time. */
export default function UpdateCheck({ status }: { status: UpdateStatusView | null }) {
  const t = useTranslation();
  const checking = status?.kind === 'checking';
  const ref = useRef<HTMLDivElement>(null);
  // The result appears at the very bottom of the drawer: keep it (and the button) in view.
  const kind = status?.kind ?? null;
  useEffect(() => {
    if (kind) ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [kind]);
  // The result goes above the button, so "Check for updates" stays the last thing in Settings.
  return (
    <div ref={ref} style={styles.block}>
      <span role="status" aria-live="polite" style={status ? styles.status : styles.statusEmpty}>
        {status && <StatusText status={status} />}
      </span>
      <Button variant="secondary" size="sm" disabled={checking} onClick={() => { void checkForUpdates(); }} style={styles.button}>
        {t('settings_checkForUpdates')}
      </Button>
    </div>
  );
}

function StatusText({ status }: { status: UpdateStatusView }) {
  const t = useTranslation();
  switch (status.kind) {
    case 'checking':
      return <span style={styles.muted}>{t('settings_updateChecking')}</span>;
    case 'upToDate':
      return <span style={styles.ok}>{t('settings_upToDate')}</span>;
    case 'failed':
      return <span style={styles.error}>{t('settings_updateCheckFailed')}</span>;
    case 'streamlink':
      return <span style={styles.muted}>{t('settings_streamlinkUpdateFound')}</span>;
    case 'downloading':
      return (
        <span style={styles.muted}>
          {t('settings_updateDownloading').replace('{version}', status.version).replace('{progress}', String(status.percent))}
        </span>
      );
    case 'available':
      return (
        <button style={styles.link} onClick={() => window.electronAPI.openExternal(status.releaseUrl)}>
          <ExternalLink size={12} />{t('settings_versionAvailable').replace('{version}', status.version)}
        </button>
      );
    case 'ready':
      return (
        <span style={styles.ready}>
          <span style={styles.ok}>{t('settings_updateReady').replace('{version}', status.version)}</span>
          <Button variant="primary" size="sm" onClick={() => { void installUpdate(); }}>
            <RotateCw size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />{t('topbar_restartToUpdate')}
          </Button>
        </span>
      );
  }
}

const styles: Record<string, React.CSSProperties> = {
  // scrollMarginBottom: scrolling it into view also reveals the space below the last section.
  block: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', marginTop: 4, scrollMarginBottom: 16 },
  status: { fontSize: fontSize.sm, minWidth: 0, marginBottom: 8 },
  // Kept in the DOM (a live region must exist before it changes) but takes no room when empty.
  statusEmpty: { fontSize: fontSize.sm },
  button: { alignSelf: 'flex-start' },
  muted: { color: color.textTertiary },
  ok: { color: color.successText },
  error: { color: color.dangerText },
  ready: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  link: { background: 'none', border: 'none', color: color.warning, cursor: 'pointer', padding: 0, fontSize: fontSize.sm, display: 'flex', alignItems: 'center', gap: 4 },
};
