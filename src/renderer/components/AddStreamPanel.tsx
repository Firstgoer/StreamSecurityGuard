import React, { useState, useEffect } from 'react';
import { streamsStore } from '../store/streams-store';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

interface Props { slotIndex: number; onClose: () => void; }

export default function AddStreamPanel({ slotIndex, onClose }: Props) {
  const [input, setInput] = useState('');
  const [following, setFollowing] = useState<string[]>([]);
  const defaultQuality = 'best';

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.getFollowing().then((channels: any[]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setFollowing(Array.isArray(channels) ? channels.map((c: any) => c.login ?? c) : []);
    });
  }, []);

  async function add(channel: string) {
    const name = channel.trim().toLowerCase();
    if (!name) return;
    streamsStore.getState().setChannel(slotIndex, name, defaultQuality);
    await window.electronAPI.addStream(slotIndex, name, defaultQuality);
    onClose();
  }

  return (
    <div style={styles.panel}>
      <div style={styles.header}>Add Stream</div>
      <input
        style={styles.input}
        placeholder="Channel name..."
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') add(input); }}
        autoFocus
      />
      {following.length > 0 && (
        <>
          <div style={styles.label}>Following (live)</div>
          <div style={styles.list}>
            {following.map(ch => (
              <button key={ch} style={styles.listItem} onClick={() => add(ch)}>{ch}</button>
            ))}
          </div>
        </>
      )}
      <div style={styles.actions}>
        <button style={styles.cancelBtn} onClick={onClose}>Cancel</button>
        <button style={styles.addBtn} onClick={() => add(input)}>Add</button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: { position: 'absolute', inset: 0, background: '#111827', borderRadius: 10, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 },
  header: { color: '#f9fafb', fontSize: 16, fontWeight: 600 },
  input: { background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '8px 12px', fontSize: 14 },
  label: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  list: { display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto', maxHeight: 200 },
  listItem: { background: '#1f2937', border: 'none', color: '#d1d5db', padding: '6px 10px', textAlign: 'left', cursor: 'pointer', borderRadius: 4, fontSize: 13 },
  actions: { display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 'auto' },
  cancelBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '6px 16px', cursor: 'pointer' },
  addBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 16px', cursor: 'pointer', fontWeight: 600 },
};
