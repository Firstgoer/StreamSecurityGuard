import React, { useState } from 'react';
import { SlotBounds } from '../../shared/types';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import QualityPicker from './QualityPicker';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

interface Props {
  slotIndex: number;
  bounds: SlotBounds | undefined;
  isMain: boolean;
}

export default function StreamSlot({ slotIndex, bounds, isMain }: Props) {
  const [hovered, setHovered] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const slot = streamsStore(s => s.slots[slotIndex]);
  const { mainSlot, setMainSlot } = layoutStore();
  const { mode, isSlotMuted, toggleMute } = audioStore();
  const { setFullscreenSlot, setChatOpen, chatOpen } = uiStore();

  if (!bounds || !slot) return null;

  const isUnmutedSecondary = !isMain && mode === 'multi' && !isSlotMuted(slotIndex);
  const hasChannel = !!slot.channel;

  function handleClick() {
    if (isMain || mainSlot === null) return;
    setMainSlot(slotIndex);
  }

  function handleDoubleClick() {
    if (isMain) {
      setMainSlot(null);
    } else {
      setFullscreenSlot(slotIndex);
    }
  }

  function handleRightClick(e: React.MouseEvent) {
    e.preventDefault();
    if (mode === 'multi') {
      if (!isMain) {
        toggleMute(slotIndex);
        const muted = isSlotMuted(slotIndex); // read after toggle (state updated async, use current)
        window.electronAPI.setMute(slotIndex, muted);
      }
    } else {
      audioStore.getState().setAudioSlot(slotIndex);
      const count = streamsStore.getState().slots.length;
      for (let i = 0; i < count; i++) {
        window.electronAPI.setMute(i, i !== slotIndex);
      }
    }
  }

  function handleRefresh() {
    if (!slot.channel) return;
    window.electronAPI.refreshStream(slotIndex, slot.channel, slot.quality);
  }

  const overlayStyle: React.CSSProperties = {
    position: 'absolute',
    left: bounds.x, top: bounds.y,
    width: bounds.width, height: bounds.height,
    pointerEvents: 'all',
    cursor: isMain ? 'default' : 'pointer',
  };

  return (
    <div
      style={overlayStyle}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleRightClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setQualityOpen(false); }}
    >
      {!hasChannel && (
        <div style={styles.emptySlot}>+</div>
      )}

      {hasChannel && (
        <div style={styles.nameLabel}>
          {slot.channel}
          {isMain && slot.delay !== null && (
            <span style={styles.delay}> · {slot.delay}s</span>
          )}
          {!isMain && hovered && slot.delay !== null && (
            <span style={styles.delay}> · {slot.delay}s</span>
          )}
        </div>
      )}

      {isUnmutedSecondary && (
        <div style={styles.unmutedIcon}>🔊</div>
      )}

      {isMain && <div style={styles.mainBadge}>MAIN</div>}

      {hovered && hasChannel && (
        <div style={styles.hoverControls}>
          {isMain && (
            <>
              <button style={styles.btn} onClick={e => { e.stopPropagation(); handleRightClick(e); }}>🔊</button>
              <button style={styles.btn} onClick={e => { e.stopPropagation(); setChatOpen(!chatOpen); }}>💬</button>
            </>
          )}
          <button style={styles.btn} onClick={e => { e.stopPropagation(); handleRefresh(); }}>↺</button>
          <button style={styles.btn} onClick={e => { e.stopPropagation(); setQualityOpen(v => !v); }}>Q</button>
        </div>
      )}

      {qualityOpen && (
        <QualityPicker
          slotIndex={slotIndex}
          currentQuality={slot.quality}
          channel={slot.channel!}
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
  nameLabel: {
    position: 'absolute', bottom: 8, left: 8,
    color: '#fff', fontSize: 12, fontFamily: 'system-ui',
    background: 'rgba(0,0,0,0.55)', borderRadius: 4, padding: '2px 6px',
    pointerEvents: 'none',
  },
  delay: { color: '#9ca3af' },
  unmutedIcon: {
    position: 'absolute', bottom: 8, right: 8,
    fontSize: 12, pointerEvents: 'none',
  },
  mainBadge: {
    position: 'absolute', top: 8, left: 8,
    background: 'rgba(99,102,241,0.85)', color: '#fff',
    fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
    pointerEvents: 'none', letterSpacing: 1,
  },
  hoverControls: {
    position: 'absolute', top: 8, right: 8,
    display: 'flex', gap: 4,
  },
  btn: {
    background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff',
    borderRadius: 4, padding: '4px 8px', cursor: 'pointer', fontSize: 13,
  },
};
