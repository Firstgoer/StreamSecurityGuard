import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { streamsStore } from '../store/streams-store';
import { useTranslation } from '../hooks/useTranslation';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

interface Props { slotIndex: number; onClose: () => void; }

export default function AddStreamPanel({ slotIndex, onClose }: Props) {
  const t = useTranslation();
  const [input, setInput] = useState('');
  const [liveFollowing, setLiveFollowing] = useState<string[]>([]);
  const [offlineFollowing, setOfflineFollowing] = useState<string[]>([]);
  const defaultQuality = 'best';

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.getFollowing().then((result: any) => {
      if (result && Array.isArray(result.live)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setLiveFollowing(result.live.map((c: any) => c.login ?? c));
        setOfflineFollowing(Array.isArray(result.offline) ? result.offline : []);
      }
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
      <div style={styles.header}>
        <span style={{ color: '#f9fafb', fontSize: 16, fontWeight: 600 }}>{t('addStream_title')}</span>
        <button style={styles.closeBtn} onClick={onClose}><X size={16} /></button>
      </div>
      <div style={styles.inputRow}>
        <input
          style={styles.input}
          placeholder={t('addStream_placeholder')}
          value={input}
          onChange={e => {
            const val = e.target.value;
            const match = val.match(/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([a-zA-Z0-9_]+)/);
            setInput(match ? match[1] : val);
          }}
          onKeyDown={e => { if (e.key === 'Enter') add(input); }}
          autoFocus
        />
        <button style={styles.addBtn} onClick={() => add(input)}>{t('addStream_button')}</button>
      </div>
      {liveFollowing.length > 0 && (
        <>
          <div style={styles.label}>{t('addStream_followingLive')}</div>
          <div style={styles.list}>
            {liveFollowing.map(ch => (
              <button key={ch} style={styles.listItem} onClick={() => add(ch)}>{ch}</button>
            ))}
          </div>
        </>
      )}
      {offlineFollowing.length > 0 && (
        <>
          <div style={styles.label}>{t('addStream_followingOffline')}</div>
          <div style={styles.list}>
            {offlineFollowing.map(ch => (
              <button key={ch} style={styles.offlineItem} onClick={() => add(ch)}>{ch}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  panel: { position: 'absolute', inset: 0, background: '#111827', borderRadius: 10, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: '0 2px', display: 'flex', alignItems: 'center' },
  inputRow: { display: 'flex', gap: 8 },
  input: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '8px 12px', fontSize: 14 },
  addBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '8px 14px', cursor: 'pointer', fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap' },
  label: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  list: { display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto', maxHeight: 200 },
  listItem: { background: '#1f2937', border: 'none', color: '#d1d5db', padding: '6px 10px', textAlign: 'left', cursor: 'pointer', borderRadius: 4, fontSize: 13 },
  offlineItem: { background: 'transparent', border: 'none', color: '#4b5563', padding: '6px 10px', textAlign: 'left', cursor: 'pointer', borderRadius: 4, fontSize: 13 },
};
