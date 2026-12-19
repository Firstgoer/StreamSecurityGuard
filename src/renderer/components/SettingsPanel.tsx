import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Pencil, Save, Trash2, X } from 'lucide-react';
import ImportPresetModal from './ImportPresetModal';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { QUALITIES, Quality, AudioMode, Preset } from '../../shared/types';
import { useTranslation } from '../hooks/useTranslation';
import { applySlotsAndStreams } from '../actions/apply-preset';
import { syncAllMutes } from '../actions/audio';
import { displayQuality } from '../display-quality';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** On/off toggle. A real button with role="switch", so Tab, Space and Enter work. */
function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} style={{
      border: 'none', padding: 0,
      width: 36, height: 20, borderRadius: 10, flexShrink: 0,
      background: checked ? '#4f46e5' : '#374151',
      cursor: 'pointer', position: 'relative', transition: 'background 0.2s',
    }}>
      <div style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%',
        background: '#fff', transition: 'left 0.15s',
      }} />
    </button>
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
          statsOpen, setStatsOpen, deviceLogin, setDeviceLogin, loginFailed, setLoginFailed,
          appVersion, streamlinkStatus, updateInfo } = uiStore();
  const { mode, setMode } = audioStore();
  const slotCount = layoutStore(s => s.slotCount);
  const slots = streamsStore(s => s.slots);
  const [presetName, setPresetName] = useState('');
  const [editingPreset, setEditingPreset] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  // Inline confirmations on the row they belong to.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState<string | null>(null);
  // Brief checkmark after "Replace list with current streams".
  const [replaced, setReplaced] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  async function handleSavePreset() {
    const name = presetName.trim();
    if (!name) return;
    // Saving under an existing name replaces that list: ask first, inline.
    if (confirmOverwrite !== name && presets.some(p => p.name === name)) {
      setConfirmOverwrite(name);
      return;
    }
    setConfirmOverwrite(null);
    const preset: Preset = { name, streams: slots.map(s => s.channel), slotCount };
    await window.electronAPI.savePreset(preset);
    setPresets([...presets.filter(p => p.name !== name), preset]);
    setPresetName('');
  }

  // Loads right away: the list is easy to switch back, so no confirmation.
  async function handleLoadPreset(preset: Preset) {
    await applySlotsAndStreams(preset.slotCount, preset.streams);
    setSettingsOpen(false);
  }

  async function handleUpdatePreset(name: string) {
    const preset: Preset = { name, streams: slots.map(s => s.channel), slotCount };
    await window.electronAPI.savePreset(preset);
    setPresets(presets.map(p => p.name === name ? preset : p));
    setReplaced(name);
    setTimeout(() => setReplaced(r => (r === name ? null : r)), 1500);
  }

  async function handleDeletePreset(name: string) {
    setConfirmDelete(null);
    await window.electronAPI.deletePreset(name);
    setPresets(presets.filter(p => p.name !== name));
  }

  function startEditPreset(name: string) {
    setEditingPreset(name);
    setEditingName(name);
    setConfirmDelete(null);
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
    syncAllMutes();
  }

  async function handleSetDefaultQuality(q: Quality) {
    setDefaultQuality(q);
    await window.electronAPI.setDefaultQuality(q);
  }

  // Forgets the saved qualities only: playing streams keep theirs (watching is never interrupted).
  async function handleClearStreamQualities() {
    await window.electronAPI.clearStreamQualities();
    clearLocalQualities();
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
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={() => setSettingsOpen(false)}><X size={16} /></button>
        </div>

        {/* Streams */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_streams')}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ ...styles.outlineBtn, flex: 1 }} onClick={handleEnterEdit}>{t('settings_editStreams')}</button>
            <button style={{ ...styles.outlineBtn, flex: 1 }} onClick={() => setImportOpen(true)}>{t('settings_importList')}</button>
          </div>
        </section>

        {/* Lists */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_presets')}</div>
          {presets.length === 0 && (
            <div style={{ color: '#4b5563', fontSize: 13, marginBottom: 8 }}>{t('settings_noPresets')}</div>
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
                  <button style={styles.iconBtnAccent} aria-label={t('a11y_saveName')} title={t('a11y_saveName')} onClick={handleRenamePreset}><Check size={13} /></button>
                  <button style={styles.iconBtn} aria-label={t('a11y_cancel')} title={t('a11y_cancel')} onClick={() => setEditingPreset(null)}><X size={13} /></button>
                </div>
              );
            }
            if (confirmDelete === p.name) {
              return (
                <div key={p.name} style={styles.presetRow}>
                  <span style={{ ...styles.presetDot, background: isCurrent ? '#22c55e' : '#374151' }} />
                  <span style={styles.confirmText}>{p.name}</span>
                  <span style={{ color: '#d1d5db', fontSize: 12 }}>{t('settings_deleteConfirm')}</span>
                  <button style={styles.confirmDanger} onClick={() => handleDeletePreset(p.name)}>{t('settings_yes')}</button>
                  <button style={styles.smallBtn} onClick={() => setConfirmDelete(null)}>{t('settings_no')}</button>
                </div>
              );
            }
            return (
              <div key={p.name} style={styles.presetRow}>
                <span style={{ ...styles.presetDot, background: isCurrent ? '#22c55e' : '#374151' }} />
                <button style={styles.presetLoadBtn} onClick={() => handleLoadPreset(p)}>{p.name}</button>
                <button style={styles.iconBtn} aria-label={t('a11y_renameList')} title={t('a11y_renameList')} onClick={() => startEditPreset(p.name)}><Pencil size={13} /></button>
                {replaced === p.name ? (
                  <span style={styles.iconBtnAccent} role="status" aria-label={t('settings_replaced')} title={t('settings_replaced')}><Check size={13} color="#4ade80" /></span>
                ) : !isCurrent && (
                  <button style={styles.iconBtn} aria-label={t('a11y_updateList')} title={t('a11y_updateList')} onClick={() => handleUpdatePreset(p.name)}><Save size={13} /></button>
                )}
                <button style={styles.iconBtnDanger} aria-label={t('a11y_deleteList')} title={t('a11y_deleteList')} onClick={() => setConfirmDelete(p.name)}><Trash2 size={13} /></button>
              </div>
            );
          })}
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <input
              style={{ ...styles.input, flex: 1, minWidth: 0 }}
              placeholder={t('settings_saveCurrentAs')}
              aria-label={t('settings_saveCurrentAs')}
              value={presetName}
              onChange={e => { setPresetName(e.target.value); setConfirmOverwrite(null); }}
              onKeyDown={e => { if (e.key === 'Enter') handleSavePreset(); }}
            />
            <button
              style={{ ...styles.primaryBtn, ...(presetName.trim() ? {} : styles.disabledBtn) }}
              disabled={!presetName.trim()}
              onClick={handleSavePreset}
            >{t('settings_save')}</button>
          </div>
          {confirmOverwrite && (
            <div style={{ ...styles.presetRow, marginTop: 6 }}>
              <span style={styles.confirmText}>{t('settings_replaceConfirm').replace('{name}', confirmOverwrite)}</span>
              <button style={styles.confirmYes} onClick={handleSavePreset}>{t('settings_yes')}</button>
              <button style={styles.smallBtn} onClick={() => setConfirmOverwrite(null)}>{t('settings_no')}</button>
            </div>
          )}
        </section>

        {/* Quality */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_quality')}</div>
          <div style={styles.rows}>
            <Row label={t('settings_defaultQuality')}>
              <select style={styles.select} aria-label={t('settings_defaultQuality')} value={defaultQuality} onChange={e => handleSetDefaultQuality(e.target.value as Quality)}>
                {QUALITIES.map(q => (
                  <option key={q} value={q}>{displayQuality(q, t)}</option>
                ))}
              </select>
            </Row>
            <Row label={t('settings_rememberQuality')}>
              <Switch label={t('settings_rememberQuality')} checked={saveQualityState} onChange={async () => { const next = !saveQualityState; setSaveQualityState(next); await window.electronAPI.setSaveQualityState(next); }} />
            </Row>
            <div>
              <Row label={t('settings_qualityMemory')}>
                <span style={{ color: '#6b7280', fontSize: 12 }}>{t('settings_saved').replace('{n}', String(qualityCount))}</span>
                <button style={styles.smallBtn} onClick={handleClearStreamQualities} disabled={qualityCount === 0}>{t('settings_clearAll')}</button>
              </Row>
              <div style={styles.hint}>{t('settings_clearQualitiesHint')}</div>
            </div>
          </div>
        </section>

        {/* Audio */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_audio')}</div>
          <div style={{ ...styles.segmented, width: '100%' }}>
            <button style={{ ...styles.segBtn, flex: 1, ...(mode === 'multi' ? styles.segActive : {}) }} aria-pressed={mode === 'multi'} onClick={() => handleSetAudioMode('multi')}>{t('settings_audioMulti')}</button>
            <button style={{ ...styles.segBtn, flex: 1, borderRight: 'none', ...(mode === 'single' ? styles.segActive : {}) }} aria-pressed={mode === 'single'} onClick={() => handleSetAudioMode('single')}>{t('settings_audioSingle')}</button>
          </div>
          <div style={{ ...styles.hint, marginTop: 6 }}>{t(mode === 'multi' ? 'settings_audioMultiHint' : 'settings_audioSingleHint')}</div>
        </section>

        {/* Playback */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_playback')}</div>
          <div style={styles.rows}>
            <div>
              <Row label={t('settings_lowLatency')}>
                <Switch label={t('settings_lowLatency')} checked={lowLatency} onChange={async () => { const next = !lowLatency; setLowLatency(next); await window.electronAPI.setLowLatency(next); }} />
              </Row>
              {lowLatency && <div style={styles.hint}>{t('settings_lowLatencyHint')}</div>}
            </div>
            <Row label={t('stats_title')}>
              <Switch label={t('stats_title')} checked={statsOpen} onChange={() => setStatsOpen(!statsOpen)} />
            </Row>
            <div>
              <Row label={t('settings_hardwareAccel')}>
                <Switch label={t('settings_hardwareAccel')}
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
          </div>
        </section>

        {/* On restart */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_onRestart')}</div>
          <Row label={t('settings_savePause')}>
            <Switch label={t('settings_savePause')} checked={savePauseState} onChange={async () => { const next = !savePauseState; setSavePauseState(next); await window.electronAPI.setSavePauseState(next); }} />
          </Row>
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

        {/* Language */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_language')}</div>
          <div style={{ ...styles.segmented, width: '100%' }}>
            <button
              style={{ ...styles.segBtn, flex: 1, ...(currentLocale === 'en' ? styles.segActive : {}) }}
              aria-pressed={currentLocale === 'en'}
              onClick={() => { window.electronAPI.setLocale('en'); uiStore.getState().setLocale('en'); }}
            >EN</button>
            <button
              style={{ ...styles.segBtn, flex: 1, borderRight: 'none', ...(currentLocale === 'ru' ? styles.segActive : {}) }}
              aria-pressed={currentLocale === 'ru'}
              onClick={() => { window.electronAPI.setLocale('ru'); uiStore.getState().setLocale('ru'); }}
            >RU</button>
          </div>
        </section>

        {/* About: versions and release links (kept out of the top bar) */}
        <section style={styles.section}>
          <div style={styles.sectionTitle}>{t('settings_about')}</div>
          <div style={styles.rows}>
            <Row label={t('settings_appVersion')}>
              <span style={styles.versionText}>{appVersion ? `v${appVersion}` : '…'}</span>
            </Row>
            {updateInfo?.app && (
              <button style={styles.linkBtn} onClick={() => window.electronAPI.openExternal(updateInfo.app!.releaseUrl)}>
                <ExternalLink size={12} />{t('settings_versionAvailable').replace('{version}', updateInfo.app.latestVersion)}
              </button>
            )}
            <Row label={t('settings_streamlinkVersion')}>
              <span style={styles.versionText}>
                {streamlinkStatus?.version ?? (streamlinkStatus && !streamlinkStatus.available ? t('settings_notFound') : '…')}
              </span>
            </Row>
            {streamlinkStatus?.updating && (
              <div style={styles.hint}>{t('topbar_updatingStreamlink').replace('{progress}', String(streamlinkStatus.progress ?? 0))}</div>
            )}
            {updateInfo?.streamlink && (
              <button style={styles.linkBtn} onClick={() => window.electronAPI.openExternal(updateInfo.streamlink!.releaseUrl)}>
                <ExternalLink size={12} />{t('settings_versionAvailable').replace('{version}', updateInfo.streamlink.latestVersion)}
              </button>
            )}
          </div>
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
  confirmText: { flex: 1, color: '#d1d5db', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  confirmDanger: { background: '#b91c1c', border: 'none', color: '#fff', borderRadius: 4, padding: '3px 10px', cursor: 'pointer', fontSize: 12 },
  disabledBtn: { opacity: 0.4, cursor: 'default' },
  versionText: { color: '#9ca3af', fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  linkBtn: { background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', padding: 0, fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  confirmYes: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 4, padding: '3px 10px', cursor: 'pointer', fontSize: 12 },
  presetRow: { display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 },
  presetDot: { width: 7, height: 7, borderRadius: '50%', flexShrink: 0 },
  presetLoadBtn: { flex: 1, background: '#1f2937', border: '1px solid #374151', color: '#d1d5db', borderRadius: 6, padding: '5px 10px', cursor: 'pointer', fontSize: 13, textAlign: 'left' },
};
