import React from 'react';
import { uiStore } from '../store/ui-store';

const KEYBOARD = [
  ['?', 'Toggle this help overlay'],
  ['Esc', 'Close overlay / exit fullscreen / close settings'],
  ['E', 'Enter / exit edit mode'],
  ['C', 'Toggle chat panel'],
  ['M', 'Toggle main stream mute (multi) / set audio source to main (single)'],
  ['F', 'Toggle fullscreen for main stream'],
  ['R', 'Refresh main stream'],
  ['D', 'Deselect main — return to equal grid'],
  ['Space', 'Toggle play/pause for main stream'],
];

const MOUSE = [
  ['Click secondary', 'Swap to main slot'],
  ['Double-click main', 'Deselect main — equal grid'],
  ['Double-click secondary', 'Fullscreen overlay'],
  ['Right-click', 'Toggle mute (multi) / set audio source (single)'],
  ['Hover main', 'Show: Audio, Chat, Refresh, Quality controls'],
  ['Hover secondary', 'Show: Refresh, Quality controls'],
];

export default function HelpOverlay() {
  const { setHelpOpen } = uiStore();

  return (
    <div style={styles.backdrop} onClick={() => setHelpOpen(false)}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>Controls</span>
          <button style={styles.closeBtn} onClick={() => setHelpOpen(false)}>✕</button>
        </div>
        <div style={styles.cols}>
          <div>
            <div style={styles.colHeader}>Keyboard</div>
            {KEYBOARD.map(([key, desc]) => (
              <div key={key} style={styles.row}>
                <kbd style={styles.kbd}>{key}</kbd>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
          <div>
            <div style={styles.colHeader}>Mouse</div>
            {MOUSE.map(([action, desc]) => (
              <div key={action} style={styles.row}>
                <span style={styles.action}>{action}</span>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modal: { background: '#111827', borderRadius: 10, padding: 28, width: 700, maxHeight: '80vh', overflowY: 'auto' },
  header: { display: 'flex', justifyContent: 'space-between', marginBottom: 20 },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', fontSize: 16, cursor: 'pointer' },
  cols: { display: 'flex', gap: 32 },
  colHeader: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  kbd: { background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, fontFamily: 'monospace', minWidth: 60, textAlign: 'center' as const },
  action: { background: '#1f2937', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, minWidth: 120 },
  desc: { color: '#9ca3af', fontSize: 13 },
};
