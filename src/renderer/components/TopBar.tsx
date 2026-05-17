import React, { useEffect, useState } from 'react';
import { HelpCircle, Pin, Settings, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';
import { SlotBounds } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props { mainBounds?: SlotBounds; }

export default function TopBar({ mainBounds }: Props) {
  const t = useTranslation();
  const { setSettingsOpen, setHelpOpen, streamlinkStatus, updateInfo, dismissedUpdates, dismissUpdate, appVersion } = uiStore();
  const slots = streamsStore(s => s.slots);
  const [visible, setVisible] = useState(true);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);

  const live = slots.filter(s => s.status === 'playing').length;
  const paused = slots.filter(s => s.status === 'paused').length;
  const hasStreams = live + paused > 0;

  useEffect(() => {
    if (!mainBounds) {
      setVisible(true);
      return;
    }
    const { x, y, width } = mainBounds;
    const onMove = (e: MouseEvent) => {
      setVisible(e.clientY < y + 60 && e.clientX >= x && e.clientX <= x + width);
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [mainBounds]);

  const showMissing = streamlinkStatus !== null && !streamlinkStatus?.available && !streamlinkStatus?.downloading;
  const showDownloading = !!streamlinkStatus?.downloading;
  const showAppUpdate = !!(updateInfo?.app && dismissedUpdates.app !== updateInfo.app.latestVersion);
  const showSlUpdate = !!(updateInfo?.streamlink && dismissedUpdates.streamlink !== updateInfo.streamlink.latestVersion);

  const barStyle: React.CSSProperties = mainBounds
    ? {
        position: 'absolute',
        left: mainBounds.x, top: mainBounds.y,
        width: mainBounds.width,
        display: 'flex', flexDirection: 'column',
        background: 'rgba(10,10,18,0.92)',
        borderBottom: '1px solid #1f2937', zIndex: 100,
        transition: 'transform 0.18s ease',
        transform: visible ? 'translateY(0)' : 'translateY(-100%)',
      }
    : {
        position: 'absolute',
        top: 0, left: 0, right: 0,
        display: 'flex', flexDirection: 'column',
        background: 'rgba(10,10,18,0.92)',
        borderBottom: '1px solid #1f2937', zIndex: 100,
      };

  return (
    <div style={barStyle}>
      {/* Control row */}
      <div style={styles.controlRow}>
        <div style={styles.left}>
          {appVersion && (
            <span style={styles.versionText}>v{appVersion}</span>
          )}
          {appVersion && streamlinkStatus?.version && (
            <span style={styles.separator}>·</span>
          )}
          {streamlinkStatus?.version && (
            <span style={styles.versionText}>streamlink {streamlinkStatus.version}</span>
          )}
          {hasStreams && (appVersion || streamlinkStatus?.version) && (
            <span style={styles.separator}>·</span>
          )}
          {hasStreams && (
            <span style={styles.versionText}>
              {live > 0 && <span style={{ color: '#22c55e' }}>{live} live</span>}
              {live > 0 && paused > 0 && <span style={styles.separator}> · </span>}
              {paused > 0 && <span style={{ color: '#6b7280' }}>{paused} paused</span>}
            </span>
          )}
        </div>
        <div style={styles.right}>
          <button
            style={{ ...styles.btn, color: alwaysOnTop ? '#818cf8' : '#9ca3af' }}
            onClick={() => {
              const next = !alwaysOnTop;
              setAlwaysOnTop(next);
              window.electronAPI.setAlwaysOnTop(next);
            }}
            title={t('topbar_alwaysOnTop')}
          >
            <Pin size={18} />
          </button>
          <button style={styles.btn} onClick={() => setHelpOpen(true)}><HelpCircle size={18} /></button>
          <button style={styles.btn} onClick={() => setSettingsOpen(true)}><Settings size={18} /></button>
        </div>
      </div>

      {/* Notification banners */}
      {showMissing && (
        <div style={{ ...styles.banner, background: '#7f1d1d', borderTop: '1px solid #991b1b' }}>
          <span style={styles.bannerText}>{t('topbar_streamlinkMissing')}</span>
        </div>
      )}
      {showDownloading && (
        <div style={{ ...styles.banner, background: '#1e3a5f', borderTop: '1px solid #1d4ed8' }}>
          <span style={styles.bannerText}>
            {t('topbar_streamlinkDownloading').replace('{progress}', String(streamlinkStatus?.progress ?? 0))}
          </span>
        </div>
      )}
      {showAppUpdate && (
        <div style={{ ...styles.banner, background: '#451a03', borderTop: '1px solid #92400e' }}>
          <span style={styles.bannerText}>
            {t('topbar_appUpdate').replace('{version}', updateInfo?.app?.latestVersion ?? '')}
          </span>
          <button style={styles.linkBtn} onClick={() => window.electronAPI.openExternal(updateInfo?.app?.releaseUrl ?? '')}>
            {t('topbar_viewRelease')}
          </button>
          <button style={styles.dismissBtn} onClick={() => dismissUpdate('app', updateInfo?.app?.latestVersion ?? '')}>
            <X size={13} />
          </button>
        </div>
      )}
      {showSlUpdate && (
        <div style={{ ...styles.banner, background: '#451a03', borderTop: '1px solid #92400e' }}>
          <span style={styles.bannerText}>
            {t('topbar_streamlinkUpdate').replace('{version}', updateInfo?.streamlink?.latestVersion ?? '')}
          </span>
          <button style={styles.linkBtn} onClick={() => window.electronAPI.openExternal(updateInfo?.streamlink?.releaseUrl ?? '')}>
            {t('topbar_viewRelease')}
          </button>
          <button style={styles.dismissBtn} onClick={() => dismissUpdate('streamlink', updateInfo?.streamlink?.latestVersion ?? '')}>
            <X size={13} />
          </button>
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
  right: { display: 'flex', alignItems: 'center', gap: 4 },
  versionText: { color: '#4b5563', fontSize: 15, fontFamily: 'system-ui' },
  separator: { color: '#374151', fontSize: 15 },
  btn: {
    background: 'none', border: 'none', color: '#9ca3af',
    cursor: 'pointer', padding: '0 4px',
    display: 'flex', alignItems: 'center',
  },
  banner: {
    height: 34, display: 'flex', alignItems: 'center',
    padding: '0 12px', gap: 10,
  },
  bannerText: {
    color: '#f3f4f6', fontSize: 13, flex: 1, fontFamily: 'system-ui',
  },
  linkBtn: {
    background: 'none', border: '1px solid rgba(255,255,255,0.25)',
    color: '#fbbf24', borderRadius: 4, padding: '2px 8px',
    cursor: 'pointer', fontSize: 12, flexShrink: 0,
  },
  dismissBtn: {
    background: 'none', border: 'none', color: '#6b7280',
    cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', flexShrink: 0,
  },
};
