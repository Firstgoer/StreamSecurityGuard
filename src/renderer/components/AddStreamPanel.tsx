import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { streamsStore } from '../store/streams-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { uiStore } from '../store/ui-store';
import { usePlural, useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props { slotIndex: number; onClose: () => void; }

export default function AddStreamPanel({ slotIndex, onClose }: Props) {
  const t = useTranslation();
  const plural = usePlural();
  const [input, setInput] = useState('');
  const [liveFollowing, setLiveFollowing] = useState<string[]>([]);
  const [offlineFollowing, setOfflineFollowing] = useState<string[]>([]);
  const [selectedLive, setSelectedLive] = useState<Set<string>>(new Set());

  const slots = streamsStore(s => s.slots);
  const slotCount = layoutStore(s => s.slotCount);
  const freeSlots = slots.filter(s => s.channel === null);
  const freeCount = freeSlots.length;

  useEffect(() => {
    window.electronAPI.getFollowing().then((result) => {
      if (result && Array.isArray(result.live)) {
        setLiveFollowing(result.live.map((c) => c.login));
        setOfflineFollowing(Array.isArray(result.offline) ? result.offline : []);
      }
    });
  }, []);

  async function add(channel: string) {
    const name = channel.trim().toLowerCase();
    if (!name) return;
    const quality = uiStore.getState().getSavedQuality(name);
    streamsStore.getState().setChannel(slotIndex, name, quality);
    audioStore.getState().muteSlot(slotIndex);
    await window.electronAPI.addStream(slotIndex, name, quality);
    onClose();
  }

  function toggleLive(channel: string) {
    setSelectedLive(prev => {
      const next = new Set(prev);
      if (next.has(channel)) {
        next.delete(channel);
      } else {
        next.add(channel);
      }
      return next;
    });
  }

  async function addMultiple(channels: string[]) {
    const freeSlotIndices = slots.map((s, i) => ({ s, i }))
      .filter(({ s }) => s.channel === null)
      .map(({ i }) => i);
    for (let j = 0; j < channels.length && j < freeSlotIndices.length; j++) {
      const idx = freeSlotIndices[j];
      const name = channels[j].trim().toLowerCase();
      const quality = uiStore.getState().getSavedQuality(name);
      streamsStore.getState().setChannel(idx, name, quality);
      audioStore.getState().muteSlot(idx);
      window.electronAPI.addStream(idx, name, quality);
    }
    onClose();
  }

  const addSelectedDisabled = selectedLive.size === 0 || selectedLive.size > freeCount;

  return (
    <div style={styles.panel}>
      <div style={styles.header}>
        <span style={{ color: '#f9fafb', fontSize: 16, fontWeight: 600 }}>{t('addStream_title')}</span>
        <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={onClose}><X size={16} /></button>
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
          <div style={styles.slotInfo}>
            {plural('addStream_freeSlots', slotCount).replace('{free}', String(freeCount)).replace('{total}', String(slotCount))}
          </div>
          <div style={styles.list}>
            {liveFollowing.map(ch => (
              <button
                key={ch}
                style={{ ...styles.listItem, ...(selectedLive.has(ch) ? styles.listItemSelected : {}) }}
                aria-pressed={selectedLive.has(ch)}
                onClick={() => toggleLive(ch)}
              >
                <span style={styles.checkbox} aria-hidden="true">
                  {selectedLive.has(ch) ? '☑' : '☐'}
                </span>
                {ch}
              </button>
            ))}
          </div>
          <button
            style={{ ...styles.addBtn, ...styles.addSelectedBtn, ...(addSelectedDisabled ? styles.addSelectedDisabled : {}) }}
            disabled={addSelectedDisabled}
            onClick={() => addMultiple(Array.from(selectedLive))}
          >
            {t('addStream_addSelected').replace('{n}', String(selectedLive.size))}
          </button>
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
  inputRow: { display: 'flex', gap: 8, marginBottom: 8 },
  input: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '8px 12px', fontSize: 14 },
  addBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '8px 14px', cursor: 'pointer', fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap' },
  label: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  slotInfo: { color: '#6b7280', fontSize: 12 },
  list: { display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto', maxHeight: 200 },
  listItem: { background: '#1f2937', border: 'none', color: '#d1d5db', padding: '6px 10px', textAlign: 'left', cursor: 'pointer', borderRadius: 4, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 },
  listItemSelected: { background: '#1e1b4b', color: '#a5b4fc' },
  checkbox: { fontSize: 14, lineHeight: 1, flexShrink: 0 },
  offlineItem: { background: 'transparent', border: 'none', color: '#4b5563', padding: '6px 10px', textAlign: 'left', cursor: 'pointer', borderRadius: 4, fontSize: 13 },
  addSelectedBtn: { alignSelf: 'flex-start' },
  addSelectedDisabled: { opacity: 0.4, cursor: 'not-allowed' },
};
