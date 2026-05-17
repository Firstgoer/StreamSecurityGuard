import React, { useState } from 'react';
import { Gauge, LayoutGrid, MessageSquare, Pause, Play, Plus, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { SlotBounds } from '../../shared/types';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import QualityPicker from './QualityPicker';
import { useTranslation } from '../hooks/useTranslation';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

interface Props {
  slotIndex: number;
  bounds: SlotBounds | undefined;
  isMain: boolean;
}

export default function StreamSlot({ slotIndex, bounds, isMain }: Props) {
  const t = useTranslation();
  const [hovered, setHovered] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const slot = streamsStore(s => s.slots[slotIndex]);
  const { mainSlot, setMainSlot } = layoutStore();
  const { mode, isSlotMuted, toggleMute, audioSlot } = audioStore();
  const { setChatOpen, chatOpen } = uiStore();

  if (!bounds || !slot) return null;

  const isOffline = !!slot.channel && (slot.status === 'offline' || slot.status === 'error');
  const isPaused = slot.status === 'paused';
  const canPause = !!slot.channel && (slot.status === 'playing' || slot.status === 'paused');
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

  return (
    <div
      style={overlayStyle}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleRightClick}
      onMouseDown={handleMouseDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setQualityOpen(false); }}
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

      {hasChannel && (
        <div style={nameSt}>
          {slot.channel}
          {isMain && slot.delay !== null && (
            <span style={styles.delay}><Gauge size={delayIconSize} /> {slot.delay.toFixed(2)}s</span>
          )}
          {!isMain && hovered && slot.delay !== null && (
            <span style={styles.delay}><Gauge size={delayIconSize} /> {slot.delay.toFixed(2)}s</span>
          )}
        </div>
      )}

      {!hovered && isPaused && (
        <div style={icnSt}><Pause size={Ss} /></div>
      )}
      {!hovered && !isPaused && (isUnmutedSecondary || isAudioSource) && (
        <div style={icnSt}><Volume2 size={Ss} /></div>
      )}
      {!hovered && !isPaused && isMainMuted && (
        <div style={icnSt}><VolumeX size={Ss} /></div>
      )}

      {hovered && hasChannel && (
        <div style={ctrlSt}>
          {isMain && (
            <>
              <button style={btnSt} onClick={e => { e.stopPropagation(); setMainSlot(null); }}><LayoutGrid size={S} /></button>
              <button style={btnSt} onClick={e => { e.stopPropagation(); doMuteToggle(); }}>{isMainMuted ? <VolumeX size={S} /> : <Volume2 size={S} />}</button>
              <button style={btnSt} onClick={e => { e.stopPropagation(); setChatOpen(!chatOpen); }}><MessageSquare size={S} /></button>
            </>
          )}
          {!isMain && (
            <button style={btnSt} onClick={e => { e.stopPropagation(); doMuteToggle(); }}>{isSlotMuted(slotIndex) ? <VolumeX size={S} /> : <Volume2 size={S} />}</button>
          )}
          {canPause && (
            <button style={btnSt} onClick={e => { e.stopPropagation(); handleTogglePause(); }}>{isPaused ? <Play size={S} /> : <Pause size={S} />}</button>
          )}
          <button style={btnSt} onClick={e => { e.stopPropagation(); handleRefresh(); }}><RotateCcw size={S} /></button>
          <button style={btnSt} onClick={e => { e.stopPropagation(); setQualityOpen(v => !v); }}><SlidersHorizontal size={S} /></button>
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
