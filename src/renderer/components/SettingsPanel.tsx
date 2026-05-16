import React, { useState } from 'react';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { QUALITIES, Quality, AudioMode } from '../../shared/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

export default function SettingsPanel() {
  const { setSettingsOpen } = uiStore();
  const { mode, setMode } = audioStore();
  const { slotCount } = layoutStore();
  const slots = streamsStore(s => s.slots);
  const [presetName, setPresetName] = useState('');
  const [defaultQuality, setDefaultQualityState] = useState<Quality>('best');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [auth, setAuth] = useState<any>(null);

  async function handleSavePreset() {
    if (!presetName.trim()) return;
    const preset = { name: presetName.trim(), streams: slots.map(s => s.channel), slotCount };
    await window.electronAPI.savePreset(preset);
    setPresetName('');
  }

  async function handleSetAudioMode(m: AudioMode) {
    setMode(m);
    await window.electronAPI.setAudioMode(m);
  }

  async function handleSetDefaultQuality(q: Quality) {
    setDefaultQualityState(q);
    await window.electronAPI.setDefaultQuality(q);
  }

  async function handleLogin() { await window.electronAPI.login(); }
  async function handleLogout() { await window.electronAPI.logout(); setAuth(null); }

  function handleEnterEdit() {
    window.electronAPI.enterEditMode();
    uiStore.getState().setEditMode(true);
    setSettingsOpen(false);
  }

  return (
    <div style={styles.backdrop} onClick={() => setSettingsOpen(false)}>
      <div style={styles.drawer} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>Settings</span>
          <button style={styles.closeBtn} onClick={() => setSettingsOpen(false)}>✕</button>
        </div>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>Streams</div>
          <button style={styles.editBtn} onClick={handleEnterEdit}>Edit Streams</button>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>Default Quality</div>
          <select style={styles.select} value={defaultQuality} onChange={e => handleSetDefaultQuality(e.target.value as Quality)}>
            {QUALITIES.map(q => <option key={q} value={q}>{q}</option>)}
          </select>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>Audio Mode</div>
          <div style={styles.toggle}>
            <button style={{ ...styles.toggleBtn, ...(mode === 'multi' ? styles.toggleActive : {}) }} onClick={() => handleSetAudioMode('multi')}>Multi-source</button>
            <button style={{ ...styles.toggleBtn, ...(mode === 'single' ? styles.toggleActive : {}) }} onClick={() => handleSetAudioMode('single')}>Single source</button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>Save Preset</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input style={styles.input} placeholder="Preset name..." value={presetName} onChange={e => setPresetName(e.target.value)} />
            <button style={styles.saveBtn} onClick={handleSavePreset}>Save</button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>Account</div>
          {auth ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#d1d5db', fontSize: 13 }}>{auth.username}</span>
              <button style={styles.logoutBtn} onClick={handleLogout}>Logout</button>
            </div>
          ) : (
            <button style={styles.loginBtn} onClick={handleLogin}>Connect Twitch</button>
          )}
        </section>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 300 },
  drawer: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 320, background: '#111827', borderLeft: '1px solid #1f2937', display: 'flex', flexDirection: 'column', overflowY: 'auto' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #1f2937' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', fontSize: 16, cursor: 'pointer' },
  section: { padding: '16px 20px', borderBottom: '1px solid #1f2937' },
  sectionTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  select: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '6px 10px', fontSize: 13 },
  toggle: { display: 'flex', gap: 6 },
  toggleBtn: { background: '#1f2937', border: '1px solid #374151', color: '#9ca3af', borderRadius: 6, padding: '6px 12px', cursor: 'pointer', fontSize: 13 },
  toggleActive: { background: '#4f46e5', borderColor: '#4f46e5', color: '#fff' },
  input: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '6px 10px', fontSize: 13 },
  saveBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 14px', cursor: 'pointer' },
  editBtn: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', fontSize: 13 },
  loginBtn: { background: '#9146ff', border: 'none', color: '#fff', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', fontSize: 13 },
  logoutBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 12 },
};
