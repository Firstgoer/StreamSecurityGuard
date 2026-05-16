import React, { useEffect } from 'react';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';

interface Props { slotIndex: number; }

export default function FullscreenOverlay({ slotIndex }: Props) {
  const { setFullscreenSlot } = uiStore();
  const slot = streamsStore(s => s.slots[slotIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreenSlot(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setFullscreenSlot]);

  useEffect(() => {
    const w = window.innerWidth, h = window.innerHeight;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).electronAPI.updateBounds({ [slotIndex]: { x: 0, y: 0, width: w, height: h } });
  }, [slotIndex]);

  return (
    <div style={styles.overlay} onClick={() => setFullscreenSlot(null)}>
      <button style={styles.close} onClick={() => setFullscreenSlot(null)}>✕</button>
      {slot?.channel && <div style={styles.name}>{slot.channel}</div>}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 500,
    background: 'transparent', pointerEvents: 'all',
  },
  close: {
    position: 'absolute', top: 12, right: 12,
    background: 'rgba(0,0,0,0.65)', border: 'none', color: '#fff',
    borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', fontSize: 16,
  },
  name: {
    position: 'absolute', bottom: 12, left: 12,
    color: '#fff', fontSize: 14, background: 'rgba(0,0,0,0.55)',
    padding: '3px 8px', borderRadius: 4,
  },
};
