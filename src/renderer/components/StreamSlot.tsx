import React, { useEffect, useRef, useState } from 'react';
import { Gauge, LayoutGrid, MessageSquare, Pause, Play, Plus, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { SlotBounds } from '../../shared/types';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import QualityPicker from './QualityPicker';
import { useTranslation } from '../hooks/useTranslation';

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
  const { setMainSlot } = layoutStore();
  const { mode, isSlotMuted, toggleMute, audioSlot } = audioStore();
  const { setChatOpen, chatOpen, statsOpen, magnifiedSlot } = uiStore();

  useEffect(() => {
    if (!hovered || !isMain || !slot?.channel) return;
    if (Date.now() - infoFetchedAtRef.current < 30_000) return;
    infoFetchedAtRef.current = Date.now();
    setInfoLoading(true);
    window.electronAPI.getStreamInfo(slot.channel).then((info) => {
      setStreamInfo(info ?? null);
      setInfoLoading(false);
    });
  }, [hovered, isMain, slot?.channel]);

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

      {isOffline && (
        <div style={styles.offlineOverlay}>
          <div style={isMain ? styles.offlineNameMain : styles.offlineName}>{slot.channel}</div>
          <div style={isMain ? styles.offlineLabelMain : styles.offlineLabel}>{t('slot_offline')}</div>
        </div>
      )}

      {isNetworkError && (
        <div style={styles.offlineOverlay}>
          <div style={isMain ? styles.offlineNameMain : styles.offlineName}>{slot.channel}</div>
          <div style={isMain ? { ...styles.offlineLabelMain, color: '#f59e0b' } : { ...styles.offlineLabel, color: '#f59e0b' }}>{t('slot_network_error')}</div>
        </div>
      )}

      {hasChannel && !isOffline && !isNetworkError && (
        <div style={isMain ? { ...nameSt, display: 'flex', alignItems: 'center', gap: 8 } : nameSt}>
          {isMain && <TwitchIcon size={20} />}
          {slot.channel}
          {!isMain && hovered && slot.delay !== null && (
            <span style={styles.delay}><Gauge size={delayIconSize} /> {slot.delay.toFixed(2)}s</span>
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
              <div style={styles.infoViewers}>{t('info_viewers').replace('{count}', formatViewers(streamInfo.viewerCount))}</div>
              <div style={styles.infoMuted}>{t('info_live').replace('{duration}', formatDuration(streamInfo.startedAt))}</div>
            </>
          ) : (
            <span style={styles.infoMuted}>{t('info_unavailable')}</span>
          )}
          {slot.delay !== null && (
            <div style={styles.infoDelay}><Gauge size={13} />{slot.delay.toFixed(2)}s</div>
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

const styles: Record<string, React.CSSProperties> = {
  emptySlot: {
    position: 'absolute', inset: 0, display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    color: '#374151', fontSize: 32, background: 'rgba(0,0,0,0.3)',
  },
  offlineOverlay: {
    position: 'absolute', inset: 0, display: 'flex',
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    gap: 4, pointerEvents: 'none',
  },
  offlineName: {
    color: '#9ca3af', fontSize: 14, fontFamily: 'system-ui', fontWeight: 500,
  },
  offlineNameMain: {
    color: '#9ca3af', fontSize: 28, fontFamily: 'system-ui', fontWeight: 500,
  },
  offlineLabel: {
    color: '#4b5563', fontSize: 11, fontFamily: 'system-ui',
    textTransform: 'uppercase' as const, letterSpacing: 1,
  },
  offlineLabelMain: {
    color: '#4b5563', fontSize: 22, fontFamily: 'system-ui',
    textTransform: 'uppercase' as const, letterSpacing: 1,
  },
  nameLabel: {
    position: 'absolute', bottom: 8, left: 8,
    color: '#fff', fontSize: 12, fontFamily: 'system-ui',
    background: 'rgba(0,0,0,0.55)', borderRadius: 4, padding: '2px 6px',
    pointerEvents: 'none',
  },
  nameLabelMain: {
    position: 'absolute', bottom: 16, left: 16,
    color: '#fff', fontSize: 24, fontFamily: 'system-ui',
    background: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: '4px 12px',
    pointerEvents: 'none',
  },
  delay: { color: '#9ca3af', display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 6 },
  infoCard: {
    position: 'absolute', bottom: 88, right: 16,
    background: 'rgba(0,0,0,0.82)', borderRadius: 10, padding: '10px 14px',
    minWidth: 160, pointerEvents: 'none', fontFamily: 'system-ui',
  },
  infoTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6 },
  infoViewers: { color: '#fff', fontSize: 16, fontWeight: 600, marginBottom: 4 },
  infoMuted: { color: '#9ca3af', fontSize: 14 },
  infoDelay: { color: '#6b7280', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 },
  statusIcon: {
    position: 'absolute', bottom: 8, right: 8,
    background: 'rgba(0,0,0,0.6)', borderRadius: 4, padding: '4px 5px',
    display: 'flex', alignItems: 'center', pointerEvents: 'none',
    color: '#fff',
  },
  statusIconMain: {
    position: 'absolute', bottom: 16, right: 16,
    background: 'rgba(0,0,0,0.6)', borderRadius: 8, padding: '8px 10px',
    display: 'flex', alignItems: 'center', pointerEvents: 'none',
    color: '#fff',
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

function formatViewers(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return count.toString();
}

function formatDuration(startedAt: string): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
