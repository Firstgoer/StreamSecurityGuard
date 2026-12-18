import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Pencil, Save, Trash2, X } from 'lucide-react';
import ImportPresetModal from './ImportPresetModal';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { computeLayout, isChatShown } from '../layout/compute-layout';
import { QUALITIES, Quality, AudioMode, Preset, SlotBounds } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

function Switch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <div onClick={onChange} style={{
      width: 36, height: 20, borderRadius: 10, flexShrink: 0,
      background: checked ? '#4f46e5' : '#374151',
      cursor: 'pointer', position: 'relative', transition: 'background 0.2s',
    }}>
      <div style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%',
        background: '#fff', transition: 'left 0.15s',
      }} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 28 }}>
      <span style={{ flex: 1, color: '#d1d5db', fontSize: 13 }}>{label}</span>
      {children}
    </div>
  );
}

export default function SettingsPanel() {
  const t = useTranslation();
  const { setSettingsOpen, auth, setAuth, presets, setPresets, lowLatency, setLowLatency,
          savePauseState, setSavePauseState, saveQualityState, setSaveQualityState,
          streamQualities, clearStreamQualities: clearLocalQualities,
          defaultQuality, setDefaultQuality,
          hardwareAcceleration, setHardwareAcceleration, appliedHardwareAcceleration,
          statsOpen, setStatsOpen, deviceLogin, setDeviceLogin, loginFailed, setLoginFailed } = uiStore();
  const { mode, setMode } = audioStore();
  const { slotCount, windowWidth, windowHeight } = layoutStore();
  const { chatOpen } = uiStore();
  const slots = streamsStore(s => s.slots);
  const [presetName, setPresetName] = useState('');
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
    const layout = computeLayout({ slotCount: newCount, mainSlot: null, windowWidth, windowHeight, chatOpen: isChatShown(chatOpen, null) });
    const boundsMap: Record<number, SlotBounds> = {};
    layout.slots.forEach((b, i) => { boundsMap[i] = b; });
    await window.electronAPI.setSlotCount(boundsMap, removedSlots);
    layoutStore.getState().setSlotCount(newCount);
    streamsStore.getState().setSlotCount(newCount);
    layoutStore.getState().setMainSlot(null);
    for (let i = 0; i < newCount; i++) {
      const ch = preset.streams[i] ?? null;
      if (ch) {
        const q = uiStore.getState().getSavedQuality(ch);
        streamsStore.getState().setChannel(i, ch, q);
        audioStore.getState().muteSlot(i);
        window.electronAPI.addStream(i, ch, q);
      } else if (streamsStore.getState().slots[i]?.channel) {
        // The preset leaves this slot empty: stop whatever was playing there.
        window.electronAPI.removeStream(i);
        streamsStore.getState().removeSlot(i);
      }
    }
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
    /* istanbul ignore next */
    if (!editingPreset) return;
    const newName = editingName.trim();
    if (!newName || newName === editingPreset) { setEditingPreset(null); return; }
    const preset = presets.find(p => p.name === editingPreset);
    /* istanbul ignore next */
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
    setDefaultQuality(q);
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

  async function handleLogin() {
    setLoginFailed(false);
    const info = await window.electronAPI.login();
    if (info) setDeviceLogin(info);
    else setLoginFailed(true);
  }
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  async function handleCopy(kind: 'code' | 'link', text: string) {
    await window.electronAPI.copyText(text);
    setCopied(kind);
    setTimeout(() => setCopied(c => (c === kind ? null : c)), 1500);
  }
  async function handleCancelLogin() {
    await window.electronAPI.cancelLogin();
    setDeviceLogin(null);
  }
  async function handleLogout() { await window.electronAPI.logout(); setAuth(null); }

  function handleEnterEdit() {
    window.electronAPI.enterEditMode();
    uiStore.getState().setEditMode(true);
    setSettingsOpen(false);
  }

  const currentLocale = uiStore.getState().locale;
  const qualityCount = Object.keys(streamQualities).length;

  return (
    <>
    <div style={styles.backdrop} onClick={() => setSettingsOpen(false)}>
      <div style={styles.drawer} onClick={e => e.stopPropagation()}>

        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>{t('settings_title')}</span>
          <button style={styles.closeBtn} onClick={() => setSettingsOpen(false)}><X size={16} /></button>
        </div>

        {/* Language */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_language')}</div>
          <div style={{ ...styles.segmented, width: '100%' }}>
            <button
              style={{ ...styles.segBtn, flex: 1, ...(currentLocale === 'en' ? styles.segActive : {}) }}
              onClick={() => { window.electronAPI.setLocale('en'); uiStore.getState().setLocale('en'); }}
            >EN</button>
            <button
              style={{ ...styles.segBtn, flex: 1, borderRight: 'none', ...(currentLocale === 'ru' ? styles.segActive : {}) }}
              onClick={() => { window.electronAPI.setLocale('ru'); uiStore.getState().setLocale('ru'); }}
            >RU</button>
          </div>
        </section>

        {/* Streams */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_streams')}</div>
          <button style={styles.outlineBtn} onClick={handleEnterEdit}>{t('settings_editStreams')}</button>
        </section>

        {/* Playback */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_playback')}</div>
          <div style={styles.rows}>
            <Row label={t('settings_defaultQuality')}>
              <select style={styles.select} value={defaultQuality} onChange={e => handleSetDefaultQuality(e.target.value as Quality)}>
                {QUALITIES.map(q => (
                  <option key={q} value={q}>{q === 'best' ? t('quality_best') : q === 'worst' ? t('quality_worst') : q}</option>
                ))}
              </select>
            </Row>
            <Row label={t('settings_audioMode')}>
              <div style={styles.segmented}>
                <button style={{ ...styles.segBtn, ...(mode === 'multi' ? styles.segActive : {}) }} onClick={() => handleSetAudioMode('multi')}>{t('settings_audioMulti')}</button>
                <button style={{ ...styles.segBtn, ...(mode === 'single' ? styles.segActive : {}) }} onClick={() => handleSetAudioMode('single')}>{t('settings_audioSingle')}</button>
              </div>
            </Row>
            <Row label={t('stats_title')}>
              <Switch checked={statsOpen} onChange={() => setStatsOpen(!statsOpen)} />
            </Row>
            <div>
              <Row label={t('settings_lowLatency')}>
                <Switch checked={lowLatency} onChange={async () => { const next = !lowLatency; setLowLatency(next); await window.electronAPI.setLowLatency(next); }} />
              </Row>
              {lowLatency && <div style={styles.hint}>{t('settings_lowLatencyHint')}</div>}
            </div>
            <div>
              <Row label={t('settings_hardwareAccel')}>
                <Switch
                  checked={hardwareAcceleration}
                  onChange={async () => {
                    const next = !hardwareAcceleration;
                    setHardwareAcceleration(next);
                    await window.electronAPI.setHardwareAcceleration(next);
                  }}
                />
              </Row>
              {hardwareAcceleration !== appliedHardwareAcceleration ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <span style={styles.hint}>{t('settings_restartRequired')}</span>
                  <button style={styles.smallBtn} onClick={() => window.electronAPI.restartApp()}>
                    {t('settings_restartNow')}
                  </button>
                </div>
              ) : (
                <div style={styles.hint}>{t('settings_hardwareAccelHint')}</div>
              )}
            </div>
            <div>
              <Row label={t('settings_qualityMemory')}>
                <span style={{ color: '#6b7280', fontSize: 12 }}>{t('settings_saved').replace('{n}', String(qualityCount))}</span>
              </Row>
              <button style={{ ...styles.smallBtn, marginTop: 6 }} onClick={handleClearStreamQualities} disabled={qualityCount === 0}>{t('settings_clearAll')}</button>
            </div>
          </div>
        </section>

        {/* On Restart */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_onRestart')}</div>
          <div style={styles.rows}>
            <Row label={t('settings_savePause')}>
              <Switch checked={savePauseState} onChange={async () => { const next = !savePauseState; setSavePauseState(next); await window.electronAPI.setSavePauseState(next); }} />
            </Row>
            <Row label={t('settings_saveQuality')}>
              <Switch checked={saveQualityState} onChange={async () => { const next = !saveQualityState; setSaveQualityState(next); await window.electronAPI.setSaveQualityState(next); }} />
            </Row>
          </div>
        </section>

        {/* Account */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_account')}</div>
          {auth ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: '#d1d5db', fontSize: 13, flex: 1 }}>{auth.username}</span>
              <button style={styles.smallBtn} onClick={handleLogout}>{t('settings_logout')}</button>
            </div>
          ) : deviceLogin ? (
            <>
              <p style={styles.desc}>{t('settings_deviceCodePrompt')}</p>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <div style={{ ...styles.deviceCode, flex: 1, marginBottom: 0 }} data-testid="device-code">{deviceLogin.userCode}</div>
                <button
                  style={styles.copyBtn}
                  onClick={() => handleCopy('code', deviceLogin.userCode)}
                  title={copied === 'code' ? t('settings_copied') : t('settings_deviceCodeCopy')}
                  aria-label={t('settings_deviceCodeCopy')}
                >
                  {copied === 'code' ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  style={{ ...styles.twitchBtn, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  onClick={() => window.electronAPI.openExternal(deviceLogin.verificationUri)}
                >
                  <ExternalLink size={14} />
                  {t('settings_deviceCodeOpen')}
                </button>
                <button
                  style={styles.copyBtn}
                  onClick={() => handleCopy('link', deviceLogin.verificationUri)}
                  title={copied === 'link' ? t('settings_copied') : t('settings_deviceCodeCopyLink')}
                  aria-label={t('settings_deviceCodeCopyLink')}
                >
                  {copied === 'link' ? <Check size={16} color="#4ade80" /> : <Copy size={16} />}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <span style={{ ...styles.hint, flex: 1, marginTop: 0 }}>{t('settings_deviceCodeWaiting')}</span>
                <button style={styles.smallBtn} onClick={handleCancelLogin}>{t('settings_deviceCodeCancel')}</button>
              </div>
            </>
          ) : (
            <>
              <p style={styles.desc}>{t('settings_connectTwitchDesc')}</p>
              {loginFailed && <p style={{ ...styles.desc, color: '#f87171' }}>{t('settings_loginFailed')}</p>}
              <button style={styles.twitchBtn} onClick={handleLogin}>{t('settings_connectTwitch')}</button>
            </>
          )}
        </section>

        {/* Add presets */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_addPresets')}</div>
          <input
            style={{ ...styles.input, width: '100%', boxSizing: 'border-box' }}
            placeholder={t('settings_presetNamePlaceholder')}
            value={presetName}
            onChange={e => setPresetName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSavePreset(); }}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button style={{ ...styles.primaryBtn, flex: 1 }} onClick={handleSavePreset}>{t('settings_save')}</button>
            <button style={{ ...styles.outlineBtn, flex: 1 }} onClick={() => setImportOpen(true)}>{t('settings_import')}</button>
          </div>
        </section>

        {/* Presets list */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_presets')}</div>
          {presets.length === 0 && (
            <div style={{ color: '#4b5563', fontSize: 13 }}>{t('settings_noPresets')}</div>
          )}
          {confirmLoad && (
            <div style={styles.confirmBar}>
              <span style={{ color: '#d1d5db', fontSize: 13, flex: 1 }}>{t('settings_loadConfirm').replace('{name}', confirmLoad)}</span>
              <button style={styles.confirmYes} onClick={() => { handleLoadPreset(confirmLoad); setConfirmLoad(null); }}>{t('settings_load')}</button>
              <button style={styles.iconBtn} onClick={() => setConfirmLoad(null)}><X size={13} /></button>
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
                  <button style={styles.iconBtnAccent} onClick={handleRenamePreset}><Check size={13} /></button>
                  <button style={styles.iconBtn} onClick={() => setEditingPreset(null)}><X size={13} /></button>
                </div>
              );
            }
            return (
              <div key={p.name} style={styles.presetRow}>
                <span style={{ ...styles.presetDot, background: isCurrent ? '#22c55e' : '#374151' }} />
                <button style={styles.presetLoadBtn} onClick={() => setConfirmLoad(p.name)}>{p.name}</button>
                <button style={styles.iconBtn} onClick={() => startEditPreset(p.name)}><Pencil size={13} /></button>
                {!isCurrent && <button style={styles.iconBtn} onClick={() => handleUpdatePreset(p.name)}><Save size={13} /></button>}
                <button style={styles.iconBtnDanger} onClick={() => handleDeletePreset(p.name)}><Trash2 size={13} /></button>
              </div>
            );
          })}
        </section>

      </div>
    </div>
    {importOpen && <ImportPresetModal onClose={() => setImportOpen(false)} />}
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 300 },
  drawer: {
    position: 'absolute', right: 0, top: 0, bottom: 0, width: 300,
    background: '#111827', borderLeft: '1px solid #1f2937',
    display: 'flex', flexDirection: 'column', overflowY: 'auto',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 18px', borderBottom: '1px solid #1f2937',
  },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  section: { padding: '12px 18px', borderBottom: '1px solid #1f2937' },
  sectionTitle: { color: '#6b7280', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  rows: { display: 'flex', flexDirection: 'column', gap: 8 },
  select: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '4px 8px', fontSize: 12 },
  segmented: { display: 'flex', gap: 0, borderRadius: 6, overflow: 'hidden', border: '1px solid #374151' },
  segBtn: {
    background: '#1f2937', border: 'none', borderRight: '1px solid #374151', color: '#9ca3af',
    padding: '4px 12px', cursor: 'pointer', fontSize: 12, lineHeight: '18px',
  },
  segActive: { background: '#4f46e5', color: '#fff' },
  input: { background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '6px 10px', fontSize: 13 },
  primaryBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 },
  outlineBtn: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontSize: 13 },
  twitchBtn: { background: '#9146ff', border: 'none', color: '#fff', borderRadius: 6, padding: '7px 14px', cursor: 'pointer', fontSize: 13, width: '100%' },
  smallBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
  hint: { color: '#6b7280', fontSize: 11, marginTop: 3, paddingLeft: 0 },
  copyBtn: { background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, width: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  deviceCode: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 22, fontWeight: 600, letterSpacing: 4, textAlign: 'center', color: '#fff', background: '#111827', border: '1px solid #374151', borderRadius: 6, padding: '8px 0', marginBottom: 10, userSelect: 'text' },
  desc: { color: '#6b7280', fontSize: 12, margin: '0 0 10px', lineHeight: '1.5' },
  iconBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' },
  iconBtnAccent: { background: 'none', border: 'none', color: '#4f46e5', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' },
  iconBtnDanger: { background: 'none', border: 'none', color: '#4b5563', cursor: 'pointer', padding: 4, display: 'flex', alignItems: 'center' },
  confirmBar: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, background: '#1f2937', borderRadius: 6, padding: '6px 8px' },
  confirmYes: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 4, padding: '3px 10px', cursor: 'pointer', fontSize: 12 },
  presetRow: { display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 },
  presetDot: { width: 7, height: 7, borderRadius: '50%', flexShrink: 0 },
  presetLoadBtn: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
};
