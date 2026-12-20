import React, { useEffect, useRef, useState } from 'react';
import { Clock, ExternalLink, Gauge, LayoutGrid, MessageSquare, Pause, Play, Plus, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { SlotBounds } from '../../shared/types';
import { color } from './ui';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import { statsStore } from '../store/stats-store';
import { toggleMute } from '../actions/audio';
import { makeMain, quickLook, refreshTile, setTileVolume, togglePause } from '../actions/tiles';
import QualityPicker from './QualityPicker';
import { useTranslation } from '../hooks/useTranslation';
import { formatDelay } from './stream-slot/format';
import { useStreamInfo } from './stream-slot/useStreamInfo';
import InfoCard, { streamTitle } from './stream-slot/InfoCard';
import StatsCard from './stream-slot/StatsCard';
import VolumeControl from './stream-slot/VolumeControl';
import OfflineCard, { DeadKind } from './stream-slot/OfflineCard';
import Spinner from './stream-slot/Spinner';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };


interface Props {
  slotIndex: number;
  bounds: SlotBounds | undefined;
  isMain: boolean;
}

function TwitchIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#9146ff" style={{ flexShrink: 0 }}>
      <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714z" />
    </svg>
  );
}

export default function StreamSlot({ slotIndex, bounds, isMain }: Props) {
  const t = useTranslation();
  const [mouseOver, setMouseOver] = useState(false);
  // Keyboard focus on the tile or one of its buttons shows the controls like hover does.
  // Mouse clicks also focus, but must not keep the controls over the video after the pointer leaves.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const hovered = mouseOver || keyboardFocus;
  const [qualityOpen, setQualityOpen] = useState(false);
  const tileRef = useRef<HTMLDivElement>(null);
  // Set when the Q key opened the picker, so focus moves into it.
  const focusPickerRef = useRef(false);
  const streamStats = statsStore(s => s.stats[slotIndex] ?? null);
  const slot = streamsStore(s => s.slots[slotIndex]);
  const channel = slot?.channel ?? null;
  const { setMainSlot } = layoutStore();
  const { mode, isSlotMuted, audioSlot } = audioStore();
  const { setChatOpen, chatOpen, statsOpen, magnifiedSlot, locale } = uiStore();
  const loggedIn = uiStore(s => s.auth !== null);
  // Viewers and uptime need the Twitch login; without it the info card shows only the delay.
  const { loading: infoLoading, info: streamInfo } = useStreamInfo(channel, hovered && isMain && loggedIn);
  const qualityRequested = uiStore(s => s.qualityPickerSlot === slotIndex);

  // The Q key asks this tile to open its quality picker (App has already focused the tile).
  useEffect(() => {
    if (!qualityRequested) return;
    uiStore.getState().setQualityPickerSlot(null);
    focusPickerRef.current = true;
    setQualityOpen(true);
  }, [qualityRequested]);

  useEffect(() => {
    if (!qualityOpen || !focusPickerRef.current) return;
    focusPickerRef.current = false;
    const picker = tileRef.current?.querySelector<HTMLElement>('[data-quality-picker]');
    (picker?.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? picker?.querySelector<HTMLElement>('button'))?.focus();
  }, [qualityOpen]);

  const slotVolume = slot?.volume ?? 1;

  if (!bounds || !slot) return null;
  // The UI shell sits above every native stream view, so tile overlays would
  // draw over the magnified video. Hide them all until the magnifier is released.
  if (magnifiedSlot !== null) return null;

  const deadKind: DeadKind | null = slot.channel && (slot.status === 'offline' || slot.status === 'network_error' || slot.status === 'error')
    ? slot.status : null;
  const isLoading = !!slot.channel && slot.status === 'loading';
  const isPaused = slot.status === 'paused';
  // The delay keeps growing while paused, so it means nothing then.
  const showDelay = slot.delay !== null && !isPaused;
  // Far behind live (30 s, with hysteresis: behind-live.ts): an amber icon on every tile and a
  // highlighted reload button. Never reloads by itself.
  const behindLive = !!slot.behindLive && slot.status === 'playing' && slot.delay !== null;
  const behindSecs = behindLive ? String(Math.round(slot.delay!)) : '';
  const behindText = t('slot_behindLive').replace('{n}', behindSecs);
  const refreshBehindText = t('a11y_refreshBehind').replace('{n}', behindSecs);
  const canPause = !!slot.channel && (slot.status === 'playing' || slot.status === 'paused');
  const isInactive = deadKind !== null;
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

  // An empty tile opens the Add streams panel for itself; a stream tile becomes main.
  function activate() {
    if (!hasChannel) uiStore.getState().openAddStreams(slotIndex);
    else makeMain(slotIndex);
  }

  function handleClick() {
    if (isMain) return;
    activate();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // Only on the tile itself: Enter on a button inside activates that button.
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    activate();
  }

  function handleFocus(e: React.FocusEvent) {
    setKeyboardFocus((e.target as HTMLElement).matches(':focus-visible'));
  }

  function handleBlur(e: React.FocusEvent) {
    // Focus moving between the tile and its own buttons keeps the controls up.
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setKeyboardFocus(false);
      setQualityOpen(false);
    }
  }

  function handleDoubleClick() {
    if (isMain) setMainSlot(null);
  }

  function handleRightClick(e: React.MouseEvent) {
    e.preventDefault();
    if (isMain) toggleMute(slotIndex); // secondary right-click handled by onMouseDown (magnify)
  }

  function handleMouseDown(e: React.MouseEvent) {
    if (isMain || !hasChannel) return;
    if (e.button === 1) {
      // Middle click on secondary → mute toggle
      e.preventDefault();
      toggleMute(slotIndex);
    } else if (e.button === 2) {
      // Right hold on secondary → magnify
      e.preventDefault();
      quickLook(slotIndex);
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

  const tileLabel = !hasChannel
    ? t('a11y_addStream').replace('{n}', String(slotIndex + 1))
    : t(isMain ? 'a11y_tileMain' : 'a11y_tile').replace('{n}', String(slotIndex + 1)).replace('{channel}', slot.channel!);
  // Native tooltip (shows only after the pointer rests): the empty tile's action, or a
  // secondary's mouse gestures, which are otherwise hidden.
  // Secondary tiles add the stream's title and category there too (nothing more over the video).
  const tileTitle = !hasChannel
    ? tileLabel
    : !isMain
      ? [t(mode === 'multi' ? 'tile_hintMulti' : 'tile_hintSingle'), slot.meta?.title, slot.meta?.category].filter(Boolean).join('\n')
      : undefined;
  const muted = isSlotMuted(slotIndex);
  const label = (key: Parameters<typeof t>[0]) => ({ 'aria-label': t(key), title: t(key) });

  return (
    <div
      ref={tileRef}
      data-slot-index={slotIndex}
      className="ssg-tile"
      role={hasChannel ? 'group' : 'button'}
      tabIndex={0}
      aria-label={tileLabel}
      aria-busy={isLoading || undefined}
      title={tileTitle}
      style={overlayStyle}
      onKeyDown={handleKeyDown}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleRightClick}
      onMouseDown={handleMouseDown}
      onMouseEnter={() => setMouseOver(true)}
      onMouseLeave={() => { setMouseOver(false); if (!keyboardFocus) setQualityOpen(false); }}
    >
      {!hasChannel && (
        <div style={styles.emptySlot}><Plus size={28} color={hovered ? '#9ca3af' : '#374151'} /></div>
      )}

      {isInactive && (
        <OfflineCard channel={slot.channel} kind={deadKind} errorReason={slot.errorReason} retryAt={slot.retryAt} isMain={isMain} hovered={hovered} t={t} />
      )}

      {hasChannel && !isInactive && (
        <div style={nameSt}>
          {isMain && <TwitchIcon size={20} />}
          <span style={styles.nameText}>{slot.channel}</span>
          {behindLive && (
            <span role="img" data-behind-live style={styles.behindIcon} aria-label={behindText} title={behindText}>
              <Clock size={isMain ? 20 : 12} color={color.warning} />
            </span>
          )}
          {isMain && hovered && (
            <button
              style={styles.openLink}
              className="ssg-open-link"
              {...label('a11y_openOnTwitch')}
              // A click here must not reach the tile (main / grid / mute gestures).
              onClick={e => { e.stopPropagation(); void window.electronAPI.openExternal(`https://www.twitch.tv/${encodeURIComponent(slot.channel!)}`); }}
              onDoubleClick={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              onContextMenu={e => e.stopPropagation()}
            ><ExternalLink size={18} /></button>
          )}
          {isLoading && <Spinner size={isMain ? 18 : 10} />}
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
            <button style={btnSt} {...label('a11y_grid')} onClick={e => { e.stopPropagation(); setMainSlot(null); }}><LayoutGrid size={S} /></button>
          )}
          <VolumeControl
            muted={muted}
            muteLabel={t(muted ? 'a11y_unmute' : 'a11y_mute')}
            volumeLabel={t('a11y_volume')}
            volume={slotVolume}
            isMain={isMain}
            bounds={bounds}
            buttonStyle={btnSt}
            iconSize={S}
            onToggleMute={() => toggleMute(slotIndex)}
            onVolumeChange={v => setTileVolume(slotIndex, v)}
          />
          {isMain && (
            <button style={btnSt} {...label('a11y_chat')} aria-pressed={chatOpen} onClick={e => { e.stopPropagation(); setChatOpen(!chatOpen); }}><MessageSquare size={S} /></button>
          )}
          {canPause && (
            <button style={btnSt} {...label(isPaused ? 'a11y_resume' : 'a11y_pause')} onClick={e => { e.stopPropagation(); togglePause(slotIndex); }}>{isPaused ? <Play size={S} /> : <Pause size={S} />}</button>
          )}
          {/* Far behind live: the reload button (which restarts at live) is highlighted and says why.
              While the stream is (re)starting its arrow spins (quiet background retries send no
              `loading`, so they don't spin it). */}
          <button
            style={behindLive ? { ...btnSt, boxShadow: `inset 0 0 0 ${isMain ? 2 : 1}px ${color.warning}` } : btnSt}
            data-behind-live={behindLive || undefined}
            aria-label={behindLive ? refreshBehindText : t('a11y_refresh')}
            title={behindLive ? refreshBehindText : t('a11y_refresh')}
            onClick={e => { e.stopPropagation(); refreshTile(slotIndex); }}
          ><RotateCcw size={S} color={behindLive ? color.warning : undefined} className={isLoading ? 'ssg-reloading' : undefined} data-reloading={isLoading || undefined} /></button>
          <button style={btnSt} {...label('a11y_quality')} aria-haspopup="true" aria-expanded={qualityOpen} onClick={e => { e.stopPropagation(); setQualityOpen(v => !v); }}><SlidersHorizontal size={S} /></button>
        </div>
      )}

      {hovered && isMain && hasChannel && (
        <InfoCard loggedIn={loggedIn} loading={infoLoading} info={streamInfo} about={streamTitle(loggedIn ? streamInfo : null, slot.meta)} behind={behindLive} delay={showDelay ? slot.delay! : null} t={t} locale={locale} />
      )}

      {statsOpen && streamStats && isMain && <StatsCard stats={streamStats} t={t} />}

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
  // The pill ignores the pointer; the icon takes it so its tooltip shows.
  behindIcon: { pointerEvents: 'auto', display: 'inline-flex', alignItems: 'center', marginLeft: 6, flexShrink: 0, cursor: 'help' },
  // The name pill ignores the pointer; only this button inside it takes clicks.
  openLink: {
    // Colours come from .ssg-open-link (src/index.html) so :hover can change them.
    pointerEvents: 'auto', border: 'none', cursor: 'pointer',
    padding: 2, marginLeft: -2, borderRadius: 4, display: 'flex', alignItems: 'center', flexShrink: 0,
    filter: ICON_SHADOW,
  },
  delay: { color: '#d1d5db', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 6, flexShrink: 0 },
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
};
