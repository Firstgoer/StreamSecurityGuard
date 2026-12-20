import React from 'react';
import { Gauge } from 'lucide-react';
import type { StreamInfo, StreamMeta } from '../../../shared/types';
import { formatDelay, formatDuration, formatViewers, T } from './format';
import { pluralKey } from '../../../shared/i18n/plural';
import { color } from '../ui';

/**
 * Title and category for the card: Helix's (fresher: it follows title changes; needs the login)
 * when it has them, else what streamlink reported when the stream started.
 */
export function streamTitle(info: StreamInfo | null, meta: StreamMeta | null | undefined): StreamMeta {
  return {
    title: info?.title || meta?.title || '',
    category: info?.category || meta?.category || '',
  };
}

interface Props {
  /** Logged in to Twitch: viewers and uptime come from the Twitch API, which needs the login. */
  loggedIn: boolean;
  loading: boolean;
  info: StreamInfo | null;
  /** Title and category (see streamTitle); empty strings hide them. */
  about: StreamMeta;
  /** Seconds behind live, or null when it should not be shown (unknown or paused). */
  delay: number | null;
  /** Far behind live: the delay is shown in amber. */
  behind?: boolean;
  /** The rendition on screen when the quality is Auto / Match tile size (e.g. '720p60'), else null. */
  rendition?: string | null;
  t: T;
  locale: string;
}

/**
 * Title, category, viewer count, uptime and delay, shown while the main tile is hovered. Viewers
 * and uptime need a Twitch login; title and category come from streamlink without one.
 */
export default function InfoCard({ loggedIn, loading, info, about, delay, behind = false, rendition = null, t, locale }: Props) {
  const { title, category } = about;
  if (!loggedIn && delay === null && !title && !category && !rendition) return null;
  return (
    <div style={styles.infoCard}>
      {title && <div style={styles.infoTitle} title={title}>{title}</div>}
      {category && <div style={styles.infoCategory}>{category}</div>}
      {(title || category) && (loggedIn || delay !== null || !!rendition) && <div style={styles.divider} />}
      {!loggedIn ? null : loading ? (
        <span style={styles.infoMuted}>{t('info_loading')}</span>
      ) : info ? (
        <>
          <div style={styles.infoViewers}>{t(pluralKey('info_viewers', Math.min(info.viewerCount, 1000), locale)).replace('{count}', formatViewers(info.viewerCount, t, locale))}</div>
          <div style={styles.infoMuted}>{t('info_live').replace('{duration}', formatDuration(info.startedAt, t))}</div>
        </>
      ) : (
        <span style={styles.infoMuted}>{t('info_unavailable')}</span>
      )}
      {(delay !== null || rendition) && (
        <div style={loggedIn ? styles.infoDelay : styles.infoDelayOnly}>
          {delay !== null && (
            <span data-behind={behind || undefined} style={{ ...styles.delayValue, ...(behind ? { color: color.warningText } : {}) }}><Gauge size={13} />{formatDelay(delay, t, locale)}</span>
          )}
          {rendition && (
            <span data-rendition style={styles.rendition} title={t('info_rendition').replace('{level}', rendition)}>{rendition}</span>
          )}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  infoCard: {
    position: 'absolute', bottom: 88, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 10, padding: '10px 14px',
    minWidth: 160, maxWidth: 'min(380px, calc(100% - 32px))', boxSizing: 'border-box',
    pointerEvents: 'none', fontFamily: 'system-ui',
  },
  // Two lines at most, then an ellipsis.
  infoTitle: {
    color: '#fff', fontSize: 14, fontWeight: 600, lineHeight: 1.3,
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
  },
  infoCategory: { color: '#a78bfa', fontSize: 13, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  divider: { height: 1, background: 'rgba(255,255,255,0.12)', margin: '8px 0' },
  infoViewers: { color: '#fff', fontSize: 16, fontWeight: 600, marginBottom: 4 },
  infoMuted: { color: '#9ca3af', fontSize: 14 },
  infoDelay: { color: '#9ca3af', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 },
  infoDelayOnly: { color: '#9ca3af', fontSize: 14, display: 'flex', alignItems: 'center', gap: 4 },
  delayValue: { display: 'inline-flex', alignItems: 'center', gap: 4 },
  // Small and muted beside the delay: what Auto / Match tile size is playing right now.
  rendition: { color: '#6b7280', fontSize: 12, marginLeft: 'auto', paddingLeft: 10 },
};
