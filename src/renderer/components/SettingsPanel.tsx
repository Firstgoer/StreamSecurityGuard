import React, { useState } from 'react';
import { Check, Pencil, Save, Trash2, X } from 'lucide-react';
import ImportPresetModal from './ImportPresetModal';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { computeLayout } from '../layout/compute-layout';
import { QUALITIES, Quality, AudioMode, Preset } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

export default function SettingsPanel() {
  const t = useTranslation();
  const { setSettingsOpen, auth, setAuth, presets, setPresets, lowLatency, setLowLatency,
          savePauseState, setSavePauseState, saveQualityState, setSaveQualityState,
          streamQualities, clearStreamQualities: clearLocalQualities } = uiStore();
  const { mode, setMode } = audioStore();
  const { slotCount, windowWidth, windowHeight } = layoutStore();
  const { chatOpen } = uiStore();
  const slots = streamsStore(s => s.slots);
  const [presetName, setPresetName] = useState('');
  const [defaultQuality, setDefaultQualityState] = useState<Quality>('best');
  const [editingPreset, setEditingPreset] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmLoad, setConfirmLoad] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  async function handleSavePreset() {
    if (!presetName.trim()) return;
    const name = presetName.trim();
    const preset: Preset = { name, streams: slots.map(s => s.channel), slotCount };
    await window.electronAPI.savePreset(preset);
    setPresets([...presets.filter(p => p.name !== name), preset]);
    setPresetName('');
  }

  async function handleLoadPreset(name: string) {
    const preset: Preset | undefined = await window.electronAPI.loadPreset(name);
    if (!preset) return;
    const newCount = preset.slotCount;
    const removedSlots: number[] = [];
    for (let i = newCount; i < slotCount; i++) removedSlots.push(i);
    const layout = computeLayout({ slotCount: newCount, mainSlot: null, windowWidth, windowHeight, chatOpen });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const boundsMap: Record<number, any> = {};
    layout.slots.forEach((b, i) => { boundsMap[i] = b; });
    await window.electronAPI.setSlotCount(boundsMap, removedSlots);
    layoutStore.getState().setSlotCount(newCount);
    streamsStore.getState().setSlotCount(newCount);
    layoutStore.getState().setMainSlot(null);
    preset.streams.forEach((ch, i) => {
      if (ch && i < newCount) {
        const q = uiStore.getState().getSavedQuality(ch);
        streamsStore.getState().setChannel(i, ch, q);
        window.electronAPI.addStream(i, ch, q);
      }
    });
    setSettingsOpen(false);
  }

  async function handleUpdatePreset(name: string) {
    const preset: Preset = { name, streams: slots.map(s => s.channel), slotCount };
    await window.electronAPI.savePreset(preset);
    setPresets(presets.map(p => p.name === name ? preset : p));
  }

  async function handleDeletePreset(name: string) {
    await window.electronAPI.deletePreset(name);
    setPresets(presets.filter(p => p.name !== name));
  }

  function startEditPreset(name: string) {
    setEditingPreset(name);
    setEditingName(name);
    setConfirmLoad(null);
  }

  async function handleRenamePreset() {
    if (!editingPreset) return;
    const newName = editingName.trim();
    if (!newName || newName === editingPreset) { setEditingPreset(null); return; }
    const preset = presets.find(p => p.name === editingPreset);
    if (!preset) return;
    await window.electronAPI.savePreset({ ...preset, name: newName });
    await window.electronAPI.deletePreset(editingPreset);
    setPresets(presets.map(p => p.name === editingPreset ? { ...p, name: newName } : p));
    setEditingPreset(null);
  }

  function presetMatchesCurrent(p: Preset): boolean {
    if (p.slotCount !== slotCount) return false;
    return p.streams.every((ch, i) => (ch ?? null) === (slots[i]?.channel ?? null));
  }

  async function handleSetAudioMode(m: AudioMode) {
    setMode(m);
    await window.electronAPI.setAudioMode(m);
    const count = streamsStore.getState().slots.length;
    for (let i = 0; i < count; i++) {
      window.electronAPI.setMute(i, audioStore.getState().isSlotMuted(i));
    }
  }

  async function handleSetDefaultQuality(q: Quality) {
    setDefaultQualityState(q);
    await window.electronAPI.setDefaultQuality(q);
  }

  async function handleClearStreamQualities() {
    await window.electronAPI.clearStreamQualities();
    clearLocalQualities();
    slots.forEach((slot, i) => {
      if (slot.channel) {
        streamsStore.getState().setChannel(i, slot.channel, defaultQuality);
        window.electronAPI.refreshStream(i, slot.channel, defaultQuality);
      }
    });
  }

  async function handleToggleLowLatency() {
    const next = !lowLatency;
    setLowLatency(next);
    await window.electronAPI.setLowLatency(next);
  }

  async function handleToggleSavePauseState() {
    const next = !savePauseState;
    setSavePauseState(next);
    await window.electronAPI.setSavePauseState(next);
  }

  async function handleToggleSaveQualityState() {
    const next = !saveQualityState;
    setSaveQualityState(next);
    await window.electronAPI.setSaveQualityState(next);
  }

  async function handleLogin() { await window.electronAPI.login(); }
  async function handleLogout() { await window.electronAPI.logout(); setAuth(null); }

  function handleEnterEdit() {
    window.electronAPI.enterEditMode();
    uiStore.getState().setEditMode(true);
    setSettingsOpen(false);
  }

  const currentLocale = uiStore.getState().locale;

  return (
    <>
    <div style={styles.backdrop} onClick={() => setSettingsOpen(false)}>
      <div style={styles.drawer} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>{t('settings_title')}</span>
          <button style={styles.closeBtn} onClick={() => setSettingsOpen(false)}><X size={16} /></button>
        </div>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_language')}</div>
          <div style={styles.toggle}>
            <button
              style={{ ...styles.toggleBtn, ...(currentLocale === 'en' ? styles.toggleActive : {}) }}
              onClick={() => {
                window.electronAPI.setLocale('en');
                uiStore.getState().setLocale('en');
              }}
            >EN</button>
            <button
              style={{ ...styles.toggleBtn, ...(currentLocale === 'ru' ? styles.toggleActive : {}) }}
              onClick={() => {
                window.electronAPI.setLocale('ru');
                uiStore.getState().setLocale('ru');
              }}
            >RU</button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_streams')}</div>
          <button style={styles.editBtn} onClick={handleEnterEdit}>{t('settings_editStreams')}</button>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_defaultQuality')}</div>
          <select style={styles.select} value={defaultQuality} onChange={e => handleSetDefaultQuality(e.target.value as Quality)}>
            {QUALITIES.map(q => <option key={q} value={q}>{q === 'best' ? t('quality_best') : q === 'worst' ? t('quality_worst') : q}</option>)}
          </select>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_streamQualityMemory')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ color: '#6b7280', fontSize: 13, flex: 1 }}>
              {t('settings_saved').replace('{n}', String(Object.keys(streamQualities).length))}
            </span>
            <button style={styles.clearBtn} onClick={handleClearStreamQualities} disabled={Object.keys(streamQualities).length === 0}>
              {t('settings_clearAll')}
            </button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_audioMode')}</div>
          <div style={styles.toggle}>
            <button style={{ ...styles.toggleBtn, ...(mode === 'multi' ? styles.toggleActive : {}) }} onClick={() => handleSetAudioMode('multi')}>{t('settings_audioMulti')}</button>
            <button style={{ ...styles.toggleBtn, ...(mode === 'single' ? styles.toggleActive : {}) }} onClick={() => handleSetAudioMode('single')}>{t('settings_audioSingle')}</button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_lowLatency')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              style={{ ...styles.toggleBtn, ...(lowLatency ? styles.toggleActive : {}) }}
              onClick={handleToggleLowLatency}
            >
              {lowLatency ? t('settings_on') : t('settings_off')}
            </button>
            <span style={{ color: '#6b7280', fontSize: 12 }}>{t('settings_lowLatencyHint')}</span>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_savePause')}</div>
          <button
            style={{ ...styles.toggleBtn, ...(savePauseState ? styles.toggleActive : {}) }}
            onClick={handleToggleSavePauseState}
          >
            {savePauseState ? t('settings_on') : t('settings_off')}
          </button>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_saveQuality')}</div>
          <button
            style={{ ...styles.toggleBtn, ...(saveQualityState ? styles.toggleActive : {}) }}
            onClick={handleToggleSaveQualityState}
          >
            {saveQualityState ? t('settings_on') : t('settings_off')}
          </button>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_presets')}</div>
          {presets.length === 0 && (
            <div style={{ color: '#4b5563', fontSize: 13 }}>{t('settings_noPresets')}</div>
          )}
          {confirmLoad && (
            <div style={styles.confirmBar}>
              <span style={{ color: '#d1d5db', fontSize: 13, flex: 1 }}>{t('settings_loadConfirm').replace('{name}', confirmLoad)}</span>
              <button style={styles.confirmYes} onClick={() => { handleLoadPreset(confirmLoad); setConfirmLoad(null); }}>{t('settings_load')}</button>
              <button style={styles.presetDeleteBtn} onClick={() => setConfirmLoad(null)}><X size={13} /></button>
            </div>
          )}
          {presets.map(p => {
            const isCurrent = presetMatchesCurrent(p);
            if (editingPreset === p.name) {
              return (
                <div key={p.name} style={styles.presetRow}>
                  <input
                    style={{ ...styles.input, flex: 1 }}
                    value={editingName}
                    autoFocus
                    onChange={e => setEditingName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleRenamePreset(); if (e.key === 'Escape') setEditingPreset(null); }}
                  />
                  <button style={styles.presetUpdateBtn} onClick={handleRenamePreset} title="Save name"><Check size={13} /></button>
                  <button style={styles.presetDeleteBtn} onClick={() => setEditingPreset(null)}><X size={13} /></button>
                </div>
              );
            }
            return (
              <div key={p.name} style={styles.presetRow}>
                <span style={{ ...styles.presetDot, background: isCurrent ? '#22c55e' : '#374151' }} title={isCurrent ? 'Matches current layout' : ''} />
                <button style={styles.presetLoadBtn} onClick={() => setConfirmLoad(p.name)}>{p.name}</button>
                <button style={styles.presetUpdateBtn} onClick={() => startEditPreset(p.name)} title="Rename"><Pencil size={13} /></button>
                {!isCurrent && <button style={styles.presetUpdateBtn} onClick={() => handleUpdatePreset(p.name)} title="Update with current layout"><Save size={13} /></button>}
                <button style={styles.presetDeleteBtn} onClick={() => handleDeletePreset(p.name)}><Trash2 size={13} /></button>
              </div>
            );
          })}
          <div style={{ display: 'flex', gap: 8, marginTop: presets.length ? 10 : 0 }}>
            <input style={styles.input} placeholder={t('settings_presetNamePlaceholder')} value={presetName} onChange={e => setPresetName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleSavePreset(); }} />
            <button style={styles.saveBtn} onClick={handleSavePreset}>{t('settings_save')}</button>
            <button style={styles.importBtn} onClick={() => setImportOpen(true)}>{t('settings_import')}</button>
          </div>
        </section>

        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_account')}</div>
          {auth ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#d1d5db', fontSize: 13 }}>{auth.username}</span>
              <button style={styles.logoutBtn} onClick={handleLogout}>{t('settings_logout')}</button>
            </div>
          ) : (
            <button style={styles.loginBtn} onClick={handleLogin}>{t('settings_connectTwitch')}</button>
          )}
        </section>
      </div>
    </div>
    {importOpen && <ImportPresetModal onClose={() => setImportOpen(false)} />}
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 300 },
  drawer: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 320, background: '#111827', borderLeft: '1px solid #1f2937', display: 'flex', flexDirection: 'column', overflowY: 'auto' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #1f2937' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  section: { padding: '16px 20px', borderBottom: '1px solid #1f2937' },
  sectionTitle: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  select: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '6px 10px', fontSize: 13 },
  toggle: { display: 'flex', gap: 6 },
  toggleBtn: { background: '#1f2937', border: '1px solid #374151', color: '#9ca3af', borderRadius: 6, padding: '6px 12px', cursor: 'pointer', fontSize: 13 },
  toggleActive: { background: '#4f46e5', borderColor: '#4f46e5', color: '#fff' },
  input: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '6px 10px', fontSize: 13 },
  saveBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 14px', cursor: 'pointer' },
  importBtn: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 },
  editBtn: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', fontSize: 13 },
  loginBtn: { background: '#9146ff', border: 'none', color: '#fff', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', fontSize: 13 },
  logoutBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 12 },
  clearBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '5px 12px', cursor: 'pointer', fontSize: 12 },
  presetRow: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 },
  confirmBar: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, background: '#1f2937', borderRadius: 6, padding: '6px 8px' },
  confirmYes: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 4, padding: '3px 10px', cursor: 'pointer', fontSize: 12 },
  presetDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0 },
  presetLoadBtn: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '6px 10px', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
  presetUpdateBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' },
  presetDeleteBtn: { background: 'none', border: 'none', color: '#4b5563', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' },
};
