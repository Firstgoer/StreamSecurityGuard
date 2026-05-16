import React from 'react';
import { audioStore } from '../store/audio-store';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';

export default function TopBar() {
  const { mode, audioSlot } = audioStore();
  const { chatOpen, setChatOpen, setSettingsOpen } = uiStore();
  const slots = streamsStore(s => s.slots);

  const audioChannel = mode === 'single' ? slots[audioSlot]?.channel : null;

  return (
    <div style={styles.bar}>
      <div style={styles.left}>
        {mode === 'single' && audioChannel && (
          <span style={styles.audioIndicator}>🔊 {audioChannel}</span>
        )}
      </div>
      <div style={styles.right}>
        <button style={styles.btn} onClick={() => setChatOpen(!chatOpen)}>💬</button>
        <button style={styles.btn} onClick={() => setSettingsOpen(true)}>⚙</button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  bar: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 40,
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0 12px', background: 'rgba(10,10,18,0.85)',
    borderBottom: '1px solid #1f2937', zIndex: 100,
  },
  left: { display: 'flex', alignItems: 'center', gap: 8 },
  right: { display: 'flex', alignItems: 'center', gap: 8 },
  audioIndicator: { color: '#9ca3af', fontSize: 13 },
  btn: {
    background: 'none', border: 'none', color: '#9ca3af',
    fontSize: 18, cursor: 'pointer', padding: '0 4px',
  },
};
