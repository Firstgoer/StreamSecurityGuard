import React, { useEffect, useState } from 'react';
import { formatRetryIn, T } from './format';

interface Props {
  channel: string | null;
  networkError: boolean;
  /** When main retries this tile next (epoch ms), or null/undefined when no retry is planned. */
  retryAt: number | null | undefined;
  isMain: boolean;
  /** Mouse over or keyboard focus on the tile. */
  hovered: boolean;
  t: T;
}

/**
 * Centred "OFFLINE" / "NETWORK ERROR" label over a dead tile. The retry countdown is shown
 * only for disconnects (network error) and only while the tile is hovered, so a wall of
 * offline tiles doesn't fill up with ticking timers.
 */
export default function OfflineCard({ channel, networkError, retryAt, isMain, hovered, t }: Props) {
  return (
    <div style={styles.offlineOverlay}>
      <div style={isMain ? styles.offlineCardMain : styles.offlineCard}>
        <div style={isMain ? styles.offlineNameMain : styles.offlineName}>{channel}</div>
        <div
          style={{
            ...(isMain ? styles.offlineLabelMain : styles.offlineLabel),
            ...(networkError ? { color: '#fbbf24' } : null),
          }}
        >
          {networkError ? t('slot_network_error') : t('slot_offline')}
        </div>
        {networkError && hovered && retryAt != null && <RetryCountdown at={retryAt} isMain={isMain} t={t} />}
      </div>
    </div>
  );
}

/** Ticking "Retrying in 0:35" under a dead tile's label; hidden while the retry is ≥ 5 min away. */
function RetryCountdown({ at, isMain, t }: { at: number; isMain: boolean; t: T }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [at]);
  const label = formatRetryIn(at - now, t);
  if (label === null) return null;
  return <div style={isMain ? styles.retryLabelMain : styles.retryLabel}>{label}</div>;
}

// Keeps light text legible on bright frames even where the backdrop is thin.
const TEXT_SHADOW = '0 1px 2px rgba(0,0,0,0.9)';
const ELLIPSIS: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' };

const styles: Record<string, React.CSSProperties> = {
  offlineOverlay: {
    position: 'absolute', inset: 0, display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none',
  },
  // Dark pill sized to the text, so it hides no more of the tile than the label itself.
  offlineCard: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
    maxWidth: 'calc(100% - 16px)',
    background: 'rgba(0,0,0,0.65)', borderRadius: 6, padding: '4px 10px',
    fontFamily: 'system-ui', textShadow: TEXT_SHADOW,
  },
  offlineCardMain: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
    maxWidth: 'calc(100% - 32px)',
    background: 'rgba(0,0,0,0.65)', borderRadius: 12, padding: '10px 22px',
    fontFamily: 'system-ui', textShadow: TEXT_SHADOW,
  },
  offlineName: {
    color: '#e5e7eb', fontSize: 14, fontWeight: 600, ...ELLIPSIS,
  },
  offlineNameMain: {
    color: '#e5e7eb', fontSize: 28, fontWeight: 600, ...ELLIPSIS,
  },
  offlineLabel: {
    color: '#9ca3af', fontSize: 11, fontWeight: 600,
    textTransform: 'uppercase', letterSpacing: 1,
  },
  offlineLabelMain: {
    color: '#9ca3af', fontSize: 22, fontWeight: 600,
    textTransform: 'uppercase', letterSpacing: 1,
  },
  retryLabel: { color: '#9ca3af', fontSize: 11, fontVariantNumeric: 'tabular-nums' },
  retryLabelMain: { color: '#9ca3af', fontSize: 18, fontVariantNumeric: 'tabular-nums' },
};
