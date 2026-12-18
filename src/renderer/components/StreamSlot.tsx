import React, { useEffect, useRef, useState } from 'react';
import { Gauge, LayoutGrid, MessageSquare, Pause, Play, Plus, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { SlotBounds } from '../../shared/types';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import QualityPicker from './QualityPicker';
import { useTranslation } from '../hooks/useTranslation';
import type { Translations } from '../../shared/i18n';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props {
  slotIndex: number;
  bounds: SlotBounds | undefined;
  isMain: boolean;
}

// Slider height (80) + vertical padding (8 top + 8 bottom).
const VOLUME_POPUP_HEIGHT = 96;

function TwitchIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#9146ff" style={{ flexShrink: 0 }}>
      <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
    </svg>
  );
}

export default function StreamSlot({ slotIndex, bounds, isMain }: Props) {
  const t = useTranslation();
  const [hovered, setHovered] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [volumeHovered, setVolumeHovered] = useState(false);
  const [streamStats, setStreamStats] = useState<{ width: number; height: number; bufferLength: number; bandwidth: number } | null>(null);
  const [infoLoading, setInfoLoading] = useState(false);
  const [streamInfo, setStreamInfo] = useState<{ viewerCount: number; startedAt: string } | null>(null);
  const [, setTick] = useState(0);
  const infoFetchedAtRef = useRef(0);
  const slot = streamsStore(s => s.slots[slotIndex]);
  const channel = slot?.channel ?? null;
  // Channel the cached info (and its 30 s throttle) belongs to.
  const infoChannelRef = useRef<string | null>(channel);
  const { setMainSlot } = layoutStore();
  const { mode, isSlotMuted, toggleMute, audioSlot } = audioStore();
  const { setChatOpen, chatOpen, statsOpen, magnifiedSlot, locale } = uiStore();

  useEffect(() => {
    // A new channel in this tile: drop the old channel's info and throttle.
    if (infoChannelRef.current !== channel) {
      infoChannelRef.current = channel;
      infoFetchedAtRef.current = 0;
      setStreamInfo(null);
      setInfoLoading(false);
    }
    if (!hovered || !isMain || !channel) return;
    if (Date.now() - infoFetchedAtRef.current < 30_000) return;
    infoFetchedAtRef.current = Date.now();
    setInfoLoading(true);
    window.electronAPI.getStreamInfo(channel).then((info) => {
      // Ignore a late answer for a channel this tile no longer shows.
      if (infoChannelRef.current !== channel) return;
      setStreamInfo(info ?? null);
      setInfoLoading(false);
    });
  }, [hovered, isMain, channel]);

  useEffect(() => {
    if (!hovered || !isMain || !streamInfo) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [hovered, isMain, streamInfo]);

  useEffect(() => {
    window.electronAPI.onStreamStats((idx: number, stats: { width: number; height: number; bufferLength: number; bandwidth: number }) => {
      if (idx === slotIndex) setStreamStats(stats);
    });
  }, [slotIndex]);

  const slotVolume = slot?.volume ?? 1;

  function handleVolumeChange(v: number) {
    streamsStore.getState().setVolume(slotIndex, v);
    window.electronAPI.setVolume(slotIndex, v);
  }

  if (!bounds || !slot) return null;
  // The UI shell sits above every native stream view, so tile overlays would
  // draw over the magnified video. Hide them all until the magnifier is released.
  if (magnifiedSlot !== null) return null;

  const isOffline = !!slot.channel && (slot.status === 'offline' || slot.status === 'error');
  const isNetworkError = !!slot.channel && slot.status === 'network_error';
  const isPaused = slot.status === 'paused';
  // The delay keeps growing while paused, so it means nothing then.
  const showDelay = slot.delay !== null && !isPaused;
  const canPause = !!slot.channel && (slot.status === 'playing' || slot.status === 'paused');
  const isInactive = isOffline || isNetworkError;
  const isUnmutedSecondary = !isMain && mode === 'multi' && !isSlotMuted(slotIndex);
  const isMainMuted = isMain && isSlotMuted(slotIndex);
  const isAudioSource = mode === 'single' && slotIndex === audioSlot;
  const hasChannel = !!slot.channel;

  // Scale hover-control icons and labels 2× for the main (large) stream.
  const S = isMain ? 28 : 14;
  const Ss = isMain ? 26 : 13;
  const btnSt = isMain ? styles.btnMain : styles.btn;
  const ctrlSt = isMain ? styles.hoverControlsMain : styles.hoverControls;
  const nameSt = isMain ? styles.nameLabelMain : styles.nameLabel;
  const icnSt = isMain ? styles.statusIconMain : styles.statusIcon;
  const delayIconSize = isMain ? 20 : 11;

  function handleClick() {
    if (isMain) return;
    setMainSlot(slotIndex);
    audioStore.getState().setMainSlot(slotIndex);
    // Re-apply mute states to all slots now that the audio main changed
    const count = streamsStore.getState().slots.length;
    for (let i = 0; i < count; i++) {
      window.electronAPI.setMute(i, audioStore.getState().isSlotMuted(i));
    }
  }

  function handleDoubleClick() {
    if (isMain) setMainSlot(null);
  }

  function doMuteToggle() {
    if (mode === 'multi') {
      toggleMute(slotIndex);
      window.electronAPI.setMute(slotIndex, audioStore.getState().isSlotMuted(slotIndex));
    } else {
      const { audioSlot, singleMuted, setSingleMuted, setAudioSlot } = audioStore.getState();
      if (slotIndex === audioSlot) {
        // Already the audio source — toggle true mute on it
        setSingleMuted(!singleMuted);
        window.electronAPI.setMute(slotIndex, !singleMuted);
      } else {
        // Make this slot the audio source (clears singleMuted via setAudioSlot)
        setAudioSlot(slotIndex);
        const count = streamsStore.getState().slots.length;
        for (let i = 0; i < count; i++) {
          window.electronAPI.setMute(i, i !== slotIndex);
        }
      }
    }
  }

  function handleRightClick(e: React.MouseEvent) {
    e.preventDefault();
    if (isMain) doMuteToggle(); // secondary right-click handled by onMouseDown (magnify)
  }

  function handleRefresh() {
    /* istanbul ignore next */
    if (!slot.channel) return;
    streamsStore.getState().clearAvailableQualities(slotIndex);
    window.electronAPI.refreshStream(slotIndex, slot.channel, slot.quality);
  }

  function handleTogglePause() {
    const next = !isPaused;
    streamsStore.getState().setStatus(slotIndex, next ? 'paused' : 'playing');
    window.electronAPI.setPaused(slotIndex, next);
  }

  function handleMouseDown(e: React.MouseEvent) {
    if (isMain || !hasChannel) return;
    if (e.button === 1) {
      // Middle click on secondary → mute toggle
      e.preventDefault();
      doMuteToggle();
    } else if (e.button === 2) {
      // Right hold on secondary → magnify
      e.preventDefault();
      const { windowWidth, windowHeight } = layoutStore.getState();
      const mW = Math.round(windowWidth * 0.6);
      const mH = Math.round(mW * 9 / 16);
      const mx = Math.round((windowWidth - mW) / 2);
      const my = Math.round((windowHeight - mH) / 2);
      uiStore.getState().setMagnifiedSlot(slotIndex);
      window.electronAPI.magnifySlot(slotIndex, { x: mx, y: my, width: mW, height: mH });
    }
  }

  const overlayStyle: React.CSSProperties = {
    position: 'absolute',
    left: bounds.x, top: bounds.y,
    width: bounds.width, height: bounds.height,
    pointerEvents: 'all',
    cursor: isMain ? 'default' : 'pointer',
    background: hovered && !isMain && hasChannel ? 'rgba(0,0,0,0.25)' : 'transparent',
    transition: 'background 0.15s',
  };

  // Same window-edge logic as QualityPicker: open upward only if the popup top
  // would land at least 40px below the window top, otherwise flip to downward.
  const volumeButtonBarHeight = isMain ? 70 : 48;
  const volumePopupTopIfUpward = bounds.y + bounds.height - volumeButtonBarHeight - VOLUME_POPUP_HEIGHT;
  const volumeOpenUpward = volumePopupTopIfUpward >= 40;
  const volumePopupStyle: React.CSSProperties = {
    ...styles.volumePopup,
    ...(volumeOpenUpward ? { bottom: '100%' } : { top: '100%' }),
  };

  return (
    <div
      style={overlayStyle}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleRightClick}
      onMouseDown={handleMouseDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setQualityOpen(false); setVolumeHovered(false); }}
    >
      {!hasChannel && (
        <div style={styles.emptySlot}><Plus size={28} color="#374151" /></div>
      )}

      {isInactive && (
        <div style={styles.offlineOverlay}>
          <div style={isMain ? styles.offlineCardMain : styles.offlineCard}>
            <div style={isMain ? styles.offlineNameMain : styles.offlineName}>{slot.channel}</div>
            <div
              style={{
                ...(isMain ? styles.offlineLabelMain : styles.offlineLabel),
                ...(isNetworkError ? { color: '#fbbf24' } : null),
              }}
            >
              {isNetworkError ? t('slot_network_error') : t('slot_offline')}
            </div>
            {slot.retryAt != null && <RetryCountdown at={slot.retryAt} isMain={isMain} t={t} />}
          </div>
        </div>
      )}

      {hasChannel && !isInactive && (
        <div style={nameSt}>
          {isMain && <TwitchIcon size={20} />}
          <span style={styles.nameText}>{slot.channel}</span>
          {!isMain && hovered && showDelay && (
            <span style={styles.delay}><Gauge size={delayIconSize} /> {formatDelay(slot.delay!, t, locale)}</span>
          )}
        </div>
      )}

      {!hovered && !isInactive && isPaused && (
        <div style={icnSt}><Pause size={Ss} /></div>
      )}
      {!hovered && !isInactive && !isPaused && (isUnmutedSecondary || isAudioSource) && (
        <div style={icnSt}><Volume2 size={Ss} /></div>
      )}
      {!hovered && !isInactive && !isPaused && isMainMuted && (
        <div style={icnSt}><VolumeX size={Ss} /></div>
      )}

      {hovered && hasChannel && (
        <div style={ctrlSt}>
          {isMain && (
            <>
              <button style={btnSt} onClick={e => { e.stopPropagation(); setMainSlot(null); }}><LayoutGrid size={S} /></button>
              <div
                style={{ position: 'relative' }}
                onMouseEnter={() => setVolumeHovered(true)}
                onMouseLeave={() => setVolumeHovered(false)}
              >
                <button style={btnSt} onClick={e => { e.stopPropagation(); doMuteToggle(); }}>{isMainMuted ? <VolumeX size={S} /> : <Volume2 size={S} />}</button>
                {volumeHovered && (
                  <div style={volumePopupStyle} onClick={e => e.stopPropagation()}>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={slotVolume}
                      onChange={e => handleVolumeChange(parseFloat(e.target.value))}
                      style={{
                        writingMode: 'vertical-lr' as const,
                        direction: 'rtl' as const,
                        width: 28,
                        height: 80,
                        cursor: 'pointer',
                        accentColor: '#818cf8',
                      }}
                    />
                  </div>
                )}
              </div>
              <button style={btnSt} onClick={e => { e.stopPropagation(); setChatOpen(!chatOpen); }}><MessageSquare size={S} /></button>
            </>
          )}
          {!isMain && (
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setVolumeHovered(true)}
              onMouseLeave={() => setVolumeHovered(false)}
            >
              <button style={btnSt} onClick={e => { e.stopPropagation(); doMuteToggle(); }}>{isSlotMuted(slotIndex) ? <VolumeX size={S} /> : <Volume2 size={S} />}</button>
              {volumeHovered && (
                <div style={volumePopupStyle} onClick={e => e.stopPropagation()}>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={slotVolume}
                    onChange={e => handleVolumeChange(parseFloat(e.target.value))}
                    style={{
                      writingMode: 'vertical-lr' as const,
                      direction: 'rtl' as const,
                      width: 28,
                      height: 80,
                      cursor: 'pointer',
                      accentColor: '#818cf8',
                    }}
                  />
                </div>
              )}
            </div>
          )}
          {canPause && (
            <button style={btnSt} onClick={e => { e.stopPropagation(); handleTogglePause(); }}>{isPaused ? <Play size={S} /> : <Pause size={S} />}</button>
          )}
          <button style={btnSt} onClick={e => { e.stopPropagation(); handleRefresh(); }}><RotateCcw size={S} /></button>
          <button style={btnSt} onClick={e => { e.stopPropagation(); setQualityOpen(v => !v); }}><SlidersHorizontal size={S} /></button>
        </div>
      )}

      {hovered && isMain && hasChannel && (
        <div style={styles.infoCard}>
          <div style={styles.infoTitle}>{t('info_statsTitle')}</div>
          {infoLoading ? (
            <span style={styles.infoMuted}>{t('info_loading')}</span>
          ) : streamInfo ? (
            <>
              <div style={styles.infoViewers}>{t('info_viewers').replace('{count}', formatViewers(streamInfo.viewerCount, t, locale))}</div>
              <div style={styles.infoMuted}>{t('info_live').replace('{duration}', formatDuration(streamInfo.startedAt, t))}</div>
            </>
          ) : (
            <span style={styles.infoMuted}>{t('info_unavailable')}</span>
          )}
          {showDelay && (
            <div style={styles.infoDelay}><Gauge size={13} />{formatDelay(slot.delay!, t, locale)}</div>
          )}
        </div>
      )}

      {statsOpen && streamStats && isMain && (
        <div style={styles.statsCard}>
          <div style={styles.statsTitle}>{t('stats_title')}</div>
          {streamStats.width > 0 && streamStats.height > 0 && (
            <div style={styles.statRow}>{streamStats.width}×{streamStats.height}</div>
          )}
          <div style={styles.statRow}>{t('stats_buffer').replace('{n}', String(streamStats.bufferLength))}</div>
          <div style={styles.statRow}>{t('stats_bandwidth').replace('{n}', String(streamStats.bandwidth))}</div>
        </div>
      )}

      {qualityOpen && (
        <QualityPicker
          slotIndex={slotIndex}
          currentQuality={slot.quality}
          channel={slot.channel!}
          isMain={isMain}
          slotBounds={bounds}
          onClose={() => setQualityOpen(false)}
        />
      )}
    </div>
  );
}

// Keeps light text legible on bright frames even where the backdrop is thin.
const TEXT_SHADOW = '0 1px 2px rgba(0,0,0,0.9)';
const ICON_SHADOW = 'drop-shadow(0 1px 1px rgba(0,0,0,0.8))';
const ELLIPSIS: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' };

const styles: Record<string, React.CSSProperties> = {
  emptySlot: {
    position: 'absolute', inset: 0, display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    color: '#374151', fontSize: 32, background: 'rgba(0,0,0,0.3)',
  },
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
    textTransform: 'uppercase' as const, letterSpacing: 1,
  },
  offlineLabelMain: {
    color: '#9ca3af', fontSize: 22, fontWeight: 600,
    textTransform: 'uppercase' as const, letterSpacing: 1,
  },
  retryLabel: { color: '#9ca3af', fontSize: 11, fontVariantNumeric: 'tabular-nums' },
  retryLabelMain: { color: '#9ca3af', fontSize: 18, fontVariantNumeric: 'tabular-nums' },
  nameLabel: {
    position: 'absolute', bottom: 8, left: 8,
    maxWidth: 'calc(100% - 16px)',
    display: 'flex', alignItems: 'center',
    color: '#fff', fontSize: 13, fontWeight: 600, lineHeight: 1.2, fontFamily: 'system-ui',
    background: 'rgba(0,0,0,0.7)', borderRadius: 4, padding: '2px 6px',
    textShadow: TEXT_SHADOW, pointerEvents: 'none',
  },
  nameLabelMain: {
    position: 'absolute', bottom: 16, left: 16,
    maxWidth: 'calc(100% - 32px)',
    display: 'flex', alignItems: 'center', gap: 8,
    color: '#fff', fontSize: 24, fontWeight: 600, lineHeight: 1.2, fontFamily: 'system-ui',
    background: 'rgba(0,0,0,0.7)', borderRadius: 8, padding: '4px 12px',
    textShadow: TEXT_SHADOW, pointerEvents: 'none',
  },
  nameText: { ...ELLIPSIS, minWidth: 0 },
  delay: { color: '#d1d5db', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 6, flexShrink: 0 },
  infoCard: {
    position: 'absolute', bottom: 88, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 10, padding: '10px 14px',
    minWidth: 160, pointerEvents: 'none', fontFamily: 'system-ui',
  },
  infoTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  infoViewers: { color: '#fff', fontSize: 16, fontWeight: 600, marginBottom: 4 },
  infoMuted: { color: '#9ca3af', fontSize: 14 },
  infoDelay: { color: '#9ca3af', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 },
  statusIcon: {
    position: 'absolute', bottom: 8, right: 8,
    background: 'rgba(0,0,0,0.7)', borderRadius: 4, padding: '4px 5px',
    display: 'flex', alignItems: 'center', pointerEvents: 'none',
    color: '#fff', filter: ICON_SHADOW,
  },
  statusIconMain: {
    position: 'absolute', bottom: 16, right: 16,
    background: 'rgba(0,0,0,0.7)', borderRadius: 8, padding: '8px 10px',
    display: 'flex', alignItems: 'center', pointerEvents: 'none',
    color: '#fff', filter: ICON_SHADOW,
  },
  hoverControls: {
    position: 'absolute', bottom: 8, right: 8,
    display: 'flex', gap: 4,
    background: 'rgba(0,0,0,0.4)', borderRadius: 6, padding: 3,
  },
  hoverControlsMain: {
    position: 'absolute', bottom: 16, right: 16,
    display: 'flex', gap: 8,
    background: 'rgba(0,0,0,0.4)', borderRadius: 10, padding: 5,
  },
  volumePopup: {
    position: 'absolute',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(0,0,0,0.8)',
    borderRadius: 6,
    padding: '8px 4px',
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 4,
    zIndex: 200,
  },
  btn: {
    background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff',
    borderRadius: 4, padding: '5px 7px', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  btnMain: {
    background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff',
    borderRadius: 8, padding: '10px 14px', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  statsCard: {
    position: 'absolute', top: 70, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 8, padding: '8px 12px',
    minWidth: 140, pointerEvents: 'none', fontFamily: 'system-ui', zIndex: 10,
  },
  statsTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  statRow: { color: '#f9fafb', fontSize: 14, fontWeight: 500, marginTop: 2 },
};

type T = (key: keyof Translations) => string;

/** The countdown is shown only once the next retry is closer than this. */
export const RETRY_COUNTDOWN_MAX_MS = 5 * 60_000;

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

/** "Retrying in m:ss" for a retry `remainingMs` away, or null when it is ≥ 5 min away. */
export function formatRetryIn(remainingMs: number, t: T): string | null {
  if (remainingMs >= RETRY_COUNTDOWN_MAX_MS) return null;
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return t('slot_retryIn').replace('{time}', time);
}

function formatNumber(n: number, digits: number, locale: string): string {
  return n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatDelay(delay: number, t: T, locale: string): string {
  return t('slot_delay').replace('{n}', formatNumber(delay, 2, locale));
}

export function formatViewers(count: number, t: T, locale: string): string {
  if (count >= 1_000_000) return t('slot_viewersMillions').replace('{n}', formatNumber(count / 1_000_000, 1, locale));
  if (count >= 1_000) return t('slot_viewersThousands').replace('{n}', formatNumber(count / 1_000, 1, locale));
  return count.toString();
}

export function formatDuration(startedAt: string, t: T): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  if (h > 0) return t('slot_durationHms').replace('{h}', String(h)).replace('{m}', m).replace('{s}', s);
  return t('slot_durationMs').replace('{m}', String(Math.floor(secs / 60))).replace('{s}', s);
}
