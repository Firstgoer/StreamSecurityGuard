import React from 'react';
import { Gauge } from 'lucide-react';
import type { StreamInfo } from '../../../shared/types';
import { formatDelay, formatDuration, formatViewers, T } from './format';
import { pluralKey } from '../../../shared/i18n/plural';

interface Props {
  loading: boolean;
  info: StreamInfo | null;
  /** Seconds behind live, or null when it should not be shown (unknown or paused). */
  delay: number | null;
  t: T;
  locale: string;
}

/** Viewer count, uptime and delay, shown while the main tile is hovered. */
export default function InfoCard({ loading, info, delay, t, locale }: Props) {
  return (
    <div style={styles.infoCard}>
      <div style={styles.infoTitle}>{t('info_statsTitle')}</div>
      {loading ? (
        <span style={styles.infoMuted}>{t('info_loading')}</span>
      ) : info ? (
        <>
          <div style={styles.infoViewers}>{t(pluralKey('info_viewers', Math.min(info.viewerCount, 1000), locale)).replace('{count}', formatViewers(info.viewerCount, t, locale))}</div>
          <div style={styles.infoMuted}>{t('info_live').replace('{duration}', formatDuration(info.startedAt, t))}</div>
        </>
      ) : (
        <span style={styles.infoMuted}>{t('info_unavailable')}</span>
      )}
      {delay !== null && (
        <div style={styles.infoDelay}><Gauge size={13} />{formatDelay(delay, t, locale)}</div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  infoCard: {
    position: 'absolute', bottom: 88, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 10, padding: '10px 14px',
    minWidth: 160, pointerEvents: 'none', fontFamily: 'system-ui',
  },
  infoTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  infoViewers: { color: '#fff', fontSize: 16, fontWeight: 600, marginBottom: 4 },
  infoMuted: { color: '#9ca3af', fontSize: 14 },
  infoDelay: { color: '#9ca3af', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 },
};
