import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy, HelpCircle, Pin, Plus, RotateCw, Settings, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';
import { refreshTile } from '../actions/tiles';
import { installUpdate } from '../actions/updates';
import { highlightTiles } from '../actions/highlight';
import { ERROR_STATUSES, OFFLINE_STATUSES, countStreams } from '../stream-counts';
import { pluralKey } from '../../shared/i18n/plural';
import { SlotBounds } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';
import { IconButton, color, zIndex } from './ui';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props { mainBounds?: SlotBounds; }

/** Where "How to install" in the missing-streamlink banner goes (allowed by url-policy's EXTERNAL_HOSTS). */
export const STREAMLINK_INSTALL_URL = 'https://streamlink.github.io/install.html';
const BREW_COMMAND = 'brew install streamlink';
/** How long the top bar keeps "Updated to v…" after the first launch of a new version. */
export const UPDATED_NOTE_MS = 60_000;
const isMac = () => /Mac/i.test(navigator.platform);

/** Look for streamlink again; once found, restart the tiles that could not play without it. */
async function checkStreamlinkAgain(): Promise<void> {
  if (!(await window.electronAPI.recheckStreamlink())) return;
  streamsStore.getState().slots.forEach((s, i) => {
    if (s.status === 'error' && s.errorReason === 'streamlink_missing') refreshTile(i);
  });
}

/** Puts a dot between the items that are shown (falsy items are skipped). */
function joinWithSeparators(items: React.ReactNode[]): React.ReactNode[] {
  return items.filter(Boolean).flatMap((item, i) =>
    i === 0 ? [item] : [<span key={`sep-${i}`} style={styles.separator}>·</span>, item]);
}

export default function TopBar({ mainBounds }: Props) {
  const t = useTranslation();
  const { locale, setSettingsOpen, setHelpOpen, streamlinkStatus, updateInfo, updateReady, updateProgress, updateFailed, dismissedUpdates, dismissUpdate, alwaysOnTop, setAlwaysOnTop, updatedTo } = uiStore();
  const slots = streamsStore(s => s.slots);
  const [visible, setVisible] = useState(true);
  // Tabbing into the auto-hidden bar (over a main stream) slides it in.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  // Shown for a few seconds after a background streamlink update finishes.
  const [slUpdatedTo, setSlUpdatedTo] = useState<string | null>(null);
  const prevSlStatus = useRef(streamlinkStatus);
  const [brewCopied, setBrewCopied] = useState(false);
  // "Updated to v…" for the first minute after an update, seen only if the bar is revealed.
  const [appUpdatedNote, setAppUpdatedNote] = useState(false);

  useEffect(() => {
    if (!updatedTo) return;
    setAppUpdatedNote(true);
    const timer = setTimeout(() => setAppUpdatedNote(false), UPDATED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [updatedTo]);

  useEffect(() => {
    const prev = prevSlStatus.current;
    prevSlStatus.current = streamlinkStatus;
    if (!prev?.updating || streamlinkStatus?.updating) return;
    if (!streamlinkStatus?.version || streamlinkStatus.version === prev.version) return;
    setSlUpdatedTo(streamlinkStatus.version);
    const timer = setTimeout(() => setSlUpdatedTo(null), 8000);
    return () => clearTimeout(timer);
  }, [streamlinkStatus]);

  const { live, paused, offline, errors } = countStreams(slots);
  const hasStreams = live + paused > 0;

  const mbX = mainBounds?.x;
  const mbW = mainBounds?.width;

  useEffect(() => {
    if (mbX === undefined || mbW === undefined) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const onMove = (e: MouseEvent) => {
      setVisible(e.clientY < 60 && e.clientX >= mbX && e.clientX <= mbX + mbW);
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [mbX, mbW]);

  const showMissing = streamlinkStatus !== null && !streamlinkStatus.available && !streamlinkStatus.checking && !streamlinkStatus.downloading && !streamlinkStatus.extracting;
  const showChecking = !!streamlinkStatus?.checking;
  const showDownloading = !!streamlinkStatus?.downloading;
  const showExtracting = !!streamlinkStatus?.extracting;
  const showAppUpdate = !!(updateInfo?.app && dismissedUpdates.app !== updateInfo.app.latestVersion);

  const barStyle: React.CSSProperties = mainBounds
    ? {
        position: 'absolute',
        left: mainBounds.x, top: 0,
        width: mainBounds.width,
        display: 'flex', flexDirection: 'column',
        background: 'rgba(10,10,18,0.92)',
        borderBottom: `1px solid ${color.divider}`, zIndex: zIndex.topBar,
        transition: 'transform 0.18s ease',
        transform: visible || keyboardFocus ? 'translateY(0)' : 'translateY(-100%)',
      }
    : {
        position: 'absolute',
        top: 0, left: 0, right: 0,
        display: 'flex', flexDirection: 'column',
        background: 'rgba(10,10,18,0.92)',
        borderBottom: `1px solid ${color.divider}`, zIndex: zIndex.topBar,
      };

  return (
    <div
      style={barStyle}
      onFocus={e => setKeyboardFocus((e.target as HTMLElement).matches(':focus-visible'))}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeyboardFocus(false); }}
    >
      {/* Control row */}
      <div style={styles.controlRow}>
        <div style={styles.left}>
          {/* Only what matters while watching: stream counts and update states that need (or report)
              something. Versions and release links live in Settings > About. */}
          {joinWithSeparators([
            hasStreams && (
              <span key="count" style={styles.versionText}>
                {live > 0 && <span style={{ color: '#22c55e' }}>{t('topbar_live').replace('{n}', String(live))}</span>}
                {live > 0 && paused > 0 && <span style={styles.separator}> · </span>}
                {paused > 0 && <span style={{ color: '#6b7280' }}>{t('topbar_paused').replace('{n}', String(paused))}</span>}
              </span>
            ),
            // Problems, only when there are any: a click shows where those tiles are.
            (offline > 0 || errors > 0) && (
              <span key="problems" style={styles.versionGroup}>
                {offline > 0 && (
                  <button
                    style={{ ...styles.problemChip, color: color.textTertiary }}
                    title={t('topbar_showOffline')}
                    onClick={() => highlightTiles(OFFLINE_STATUSES)}
                  >{t('topbar_offline').replace('{n}', String(offline))}</button>
                )}
                {errors > 0 && (
                  <button
                    style={{ ...styles.problemChip, color: color.dangerText, borderColor: 'rgba(248,113,113,0.4)' }}
                    title={t('topbar_showErrors')}
                    onClick={() => highlightTiles(ERROR_STATUSES)}
                  >{t(pluralKey('topbar_errors', errors, locale)).replace('{n}', String(errors))}</button>
                )}
              </span>
            ),
            showAppUpdate && (
              <span key="app" style={styles.versionGroup}>
                {updateReady ? (
                  // Nothing restarts until this is clicked.
                  <button
                    style={styles.restartBtn}
                    title={t('topbar_restartToInstall').replace('{version}', updateInfo!.app!.latestVersion)}
                    onClick={() => { void installUpdate(); }}
                  ><RotateCw size={11} />{t('topbar_restartToUpdate')}</button>
                ) : updateFailed ? (
                  // Background download failed: fall back to the release page.
                  <button
                    style={styles.failedBtn}
                    title={t('topbar_appUpdate').replace('{version}', updateInfo!.app!.latestVersion)}
                    onClick={() => window.electronAPI.openExternal(updateInfo!.app!.releaseUrl)}
                  ><ArrowUp size={11} />{t('topbar_updateFailed').replace('{version}', updateInfo!.app!.latestVersion)}</button>
                ) : (
                  <span style={styles.slNote}>
                    {t('topbar_downloadingUpdate').replace('{progress}', String(updateProgress ?? 0))}
                  </span>
                )}
                {!updateReady && (
                  <button style={styles.dismissUpdateBtn} aria-label={t('a11y_dismiss')} title={t('a11y_dismiss')} onClick={() => dismissUpdate('app', updateInfo!.app!.latestVersion)}><X size={9} /></button>
                )}
              </span>
            ),
            streamlinkStatus?.updating && (
              <span key="sl" style={styles.slNote}>
                {t('topbar_updatingStreamlink').replace('{progress}', String(streamlinkStatus.progress ?? 0))}
              </span>
            ),
            appUpdatedNote && updatedTo && (
              <span key="app-done" style={{ ...styles.slNote, color: '#22c55e' }}>{t('settings_updatedTo').replace('{version}', updatedTo)}</span>
            ),
            !streamlinkStatus?.updating && slUpdatedTo && (
              <span key="sl-done" style={{ ...styles.slNote, color: '#22c55e' }}>{t('topbar_streamlinkUpdatedNote')}</span>
            ),
          ])}
        </div>
        <div style={styles.right}>
          <IconButton
            size="md"
            label={t('a11y_addStreams')}
            icon={<Plus size={18} />}
            onClick={() => uiStore.getState().openAddStreams(null)}
          />
          <IconButton
            size="md"
            tone={alwaysOnTop ? 'accent' : 'default'}
            label={t('topbar_alwaysOnTop')}
            icon={<Pin size={18} />}
            aria-pressed={alwaysOnTop}
            onClick={() => {
              const next = !alwaysOnTop;
              setAlwaysOnTop(next);
              // Main applies it and saves it, so the next launch starts pinned too.
              window.electronAPI.setAlwaysOnTop(next);
            }}
          />
          <IconButton size="md" label={t('a11y_help')} icon={<HelpCircle size={18} />} onClick={() => setHelpOpen(true)} />
          <IconButton size="md" label={t('a11y_settings')} icon={<Settings size={18} />} onClick={() => setSettingsOpen(true)} />
        </div>
      </div>

      {/* Notification banners */}
      {showMissing && (
        <div style={{ ...styles.banner, background: '#7f1d1d', borderTop: '1px solid #991b1b' }}>
          <span style={styles.bannerText}>{t('topbar_streamlinkMissing')}</span>
          <button style={styles.bannerBtn} onClick={() => window.electronAPI.openExternal(STREAMLINK_INSTALL_URL)}>
            {t('topbar_howToInstall')}
          </button>
          {isMac() && (
            <span style={styles.brewHint}>
              {t('topbar_brewHint')} <code style={styles.code}>{BREW_COMMAND}</code>
              <button
                style={styles.copyBtn}
                aria-label={brewCopied ? t('settings_copied') : t('topbar_copyCommand')}
                title={brewCopied ? t('settings_copied') : t('topbar_copyCommand')}
                onClick={() => {
                  window.electronAPI.copyText(BREW_COMMAND);
                  setBrewCopied(true);
                  setTimeout(() => setBrewCopied(false), 2000);
                }}
              >{brewCopied ? <Check size={12} /> : <Copy size={12} />}</button>
            </span>
          )}
          <button style={styles.bannerBtn} onClick={() => { void checkStreamlinkAgain(); }}>{t('topbar_checkAgain')}</button>
        </div>
      )}
      {showChecking && (
        <div style={{ ...styles.banner, background: '#1c2a1c', borderTop: '1px solid #166534' }}>
          <span style={styles.bannerText}>{t('topbar_streamlinkChecking')}</span>
        </div>
      )}
      {showDownloading && (
        <div style={{ ...styles.banner, background: '#1e3a5f', borderTop: '1px solid #1d4ed8' }}>
          <span style={styles.bannerText}>
            {t('topbar_streamlinkDownloading').replace('{progress}', String(streamlinkStatus!.progress ?? 0))}
          </span>
        </div>
      )}
      {showExtracting && (
        <div style={{ ...styles.banner, background: '#1e3a5f', borderTop: '1px solid #1d4ed8' }}>
          <span style={styles.bannerText}>
            {t('topbar_streamlinkExtracting').replace('{progress}', String(streamlinkStatus!.progress ?? 0))}
          </span>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  controlRow: {
    height: 48, display: 'flex', alignItems: 'center',
    justifyContent: 'space-between', padding: '0 8px',
  },
  left: { display: 'flex', alignItems: 'center', gap: 8 },
  right: { display: 'flex', alignItems: 'center', gap: 2 },
  versionGroup: { display: 'flex', alignItems: 'center', gap: 3 },
  problemChip: {
    background: 'rgba(255,255,255,0.04)', border: `1px solid ${color.border}`, borderRadius: 999,
    cursor: 'pointer', padding: '1px 8px', fontSize: 13, fontFamily: 'system-ui', marginLeft: 3,
  },
  versionText: { color: '#4b5563', fontSize: 15, fontFamily: 'system-ui' },
  slNote: { color: '#60a5fa', fontSize: 13, fontFamily: 'system-ui', marginLeft: 4 },
  separator: { color: '#374151', fontSize: 15 },
  failedBtn: {
    background: 'none', border: 'none', color: '#f59e0b',
    cursor: 'pointer', padding: '0 1px', marginLeft: 4,
    display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontFamily: 'system-ui',
  },
  restartBtn: {
    background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.5)', borderRadius: 4,
    color: '#22c55e', cursor: 'pointer', padding: '1px 6px', marginLeft: 4,
    display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontFamily: 'system-ui',
  },
  dismissUpdateBtn: {
    background: 'none', border: 'none', color: '#4b5563',
    cursor: 'pointer', padding: '0 1px', display: 'flex', alignItems: 'center',
  },
  banner: {
    height: 34, display: 'flex', alignItems: 'center',
    padding: '0 12px', gap: 10,
  },
  bannerText: {
    color: '#f3f4f6', fontSize: 13, flex: 1, fontFamily: 'system-ui',
  },
  bannerBtn: {
    background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.25)', borderRadius: 4,
    color: '#f9fafb', cursor: 'pointer', padding: '2px 8px', fontSize: 12, fontFamily: 'system-ui', whiteSpace: 'nowrap',
  },
  brewHint: { display: 'flex', alignItems: 'center', gap: 4, color: '#fecaca', fontSize: 12, fontFamily: 'system-ui', whiteSpace: 'nowrap' },
  code: { fontFamily: 'ui-monospace, Menlo, monospace', background: 'rgba(0,0,0,0.3)', borderRadius: 3, padding: '1px 5px', color: '#f9fafb' },
  copyBtn: { background: 'none', border: 'none', color: '#fecaca', cursor: 'pointer', padding: '0 2px', display: 'flex', alignItems: 'center' },
};
