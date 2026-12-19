import React from 'react';
import type { StreamStats } from '../../../shared/types';
import type { T } from './format';

/** Resolution, frame rate, buffer and bandwidth of the main stream (Settings > Stats). */
export default function StatsCard({ stats, t }: { stats: StreamStats; t: T }) {
  return (
    <div style={styles.statsCard}>
      <div style={styles.statsTitle}>{t('stats_title')}</div>
      {stats.width > 0 && stats.height > 0 && (
        <div style={styles.statRow}>{stats.width}×{stats.height}</div>
      )}
      {stats.fps !== undefined && (
        <div style={styles.statRow}>{t('stats_fps').replace('{n}', String(stats.fps))}</div>
      )}
      <div style={styles.statRow}>{t('stats_buffer').replace('{n}', String(stats.bufferLength))}</div>
      <div style={styles.statRow}>{t('stats_bandwidth').replace('{n}', String(stats.bandwidth))}</div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  statsCard: {
    position: 'absolute', top: 70, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 8, padding: '8px 12px',
    minWidth: 140, pointerEvents: 'none', fontFamily: 'system-ui', zIndex: 10,
  },
  statsTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  statRow: { color: '#f9fafb', fontSize: 14, fontWeight: 500, marginTop: 2 },
};
