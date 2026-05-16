import React from 'react';
import { QUALITIES, Quality } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

interface Props {
  slotIndex: number;
  currentQuality: Quality;
  channel: string;
  onClose: () => void;
}

export default function QualityPicker({ slotIndex, currentQuality, channel, onClose }: Props) {
  function pick(q: Quality) {
    window.electronAPI.setQuality(slotIndex, channel, q);
    onClose();
  }

  return (
    <div style={styles.popover} onClick={e => e.stopPropagation()}>
      {QUALITIES.map(q => (
        <button
          key={q}
          style={{ ...styles.item, ...(q === currentQuality ? styles.active : {}) }}
          onClick={() => pick(q)}
        >
          {q}
        </button>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  popover: {
    position: 'absolute', top: 36, right: 0,
    background: '#111827', border: '1px solid #374151', borderRadius: 6,
    display: 'flex', flexDirection: 'column', minWidth: 100, zIndex: 200,
  },
  item: {
    background: 'none', border: 'none', color: '#d1d5db',
    padding: '6px 12px', textAlign: 'left', cursor: 'pointer', fontSize: 13,
  },
  active: { color: '#6366f1', fontWeight: 600 },
};
