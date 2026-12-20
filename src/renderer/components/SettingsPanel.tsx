import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Pencil, Save, Trash2, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { QUALITIES, Quality, AudioMode, Preset, MinAutoQuality, MIN_AUTO_QUALITIES } from '../../shared/types';
import { usePlural, useTranslation } from '../hooks/useTranslation';
import { applySlotsAndStreams } from '../actions/apply-preset';
import { syncAllMutes } from '../actions/audio';
import { displayQuality } from '../display-quality';
import { installUpdate } from '../actions/updates';
import { forgetChannelVolumes } from '../actions/channel-volume';
import UpdateCheck, { coversAppUpdate, updateStatus } from './UpdateCheck';
import { Button, Hint, IconButton, SectionTitle, Segmented, Switch, color, fontMono, fontSize, radius, zIndex } from './ui';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 28 }}>
      <span style={{ flex: 1, minWidth: 0, color: color.textSecondary, fontSize: fontSize.md }}>{label}</span>
      {children}
    </div>
  );
}

export default function SettingsPanel() {
  const t = useTranslation();
  const plural = usePlural();
  const { setSettingsOpen, auth, setAuth, presets, setPresets, lowLatency, setLowLatency, catchUp, setCatchUp,
          minAutoQuality, setMinAutoQuality,
          savePauseState, setSavePauseState, saveQualityState, setSaveQualityState,
          streamQualities, clearStreamQualities: clearLocalQualities, channelVolumes,
          defaultQuality, setDefaultQuality,
          hardwareAcceleration, setHardwareAcceleration, appliedHardwareAcceleration,
          statsOpen, setStatsOpen, deviceLogin, setDeviceLogin, loginFailed, setLoginFailed,
          appVersion, streamlinkStatus, updateInfo, updateReady, updateProgress, updateFailed,
          manualUpdateCheck, updatedTo } = uiStore();
  const updateView = updateStatus({ manualUpdateCheck, updateInfo, updateReady, updateProgress, updateFailed });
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
  const volumeCount = Object.keys(channelVolumes).length;

  return (
    <>
    <div style={styles.backdrop} onClick={() => setSettingsOpen(false)}>
      <div style={styles.drawer} onClick={e => e.stopPropagation()}>

        <div style={styles.header}>
          <span style={{ color: color.textPrimary, fontWeight: 600, fontSize: fontSize.lg }}>{t('settings_title')}</span>
          <IconButton label={t('a11y_close')} icon={<X size={16} />} onClick={() => setSettingsOpen(false)} />
        </div>

        {/* Streams */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_streams')}</SectionTitle>
          {/* Wraps onto two lines when the labels don't fit side by side (long translations). */}
          <div style={styles.buttonRow}>
            <Button style={styles.rowButton} onClick={handleEnterEdit}>{t('settings_editStreams')}</Button>
            <Button style={styles.rowButton} onClick={() => uiStore.getState().openAddStreams(null, 'paste')}>{t('settings_importList')}</Button>
          </div>
        </section>

        {/* Lists */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_presets')}</SectionTitle>
          {presets.length === 0 && (
            <Hint style={{ marginBottom: 8 }}>{t('settings_noPresets')}</Hint>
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
                  <IconButton tone="accent" label={t('a11y_saveName')} icon={<Check size={13} />} onClick={handleRenamePreset} />
                  <IconButton label={t('a11y_cancel')} icon={<X size={13} />} onClick={() => setEditingPreset(null)} />
                </div>
              );
            }
            if (confirmDelete === p.name) {
              return (
                <div key={p.name} style={styles.presetRow}>
                  <span style={{ ...styles.presetDot, background: isCurrent ? color.success : color.border }} />
                  <span style={styles.confirmText}>{p.name}</span>
                  <span style={{ color: color.textSecondary, fontSize: fontSize.sm }}>{t('settings_deleteConfirm')}</span>
                  <Button variant="danger" size="sm" onClick={() => handleDeletePreset(p.name)}>{t('settings_yes')}</Button>
                  <Button variant="quiet" size="sm" onClick={() => setConfirmDelete(null)}>{t('settings_no')}</Button>
                </div>
              );
            }
            return (
              <div key={p.name} style={styles.presetRow}>
                <span style={{ ...styles.presetDot, background: isCurrent ? color.success : color.border }} />
                <button style={styles.presetLoadBtn} onClick={() => handleLoadPreset(p)}>{p.name}</button>
                <IconButton label={t('a11y_renameList')} icon={<Pencil size={13} />} onClick={() => startEditPreset(p.name)} />
                {replaced === p.name ? (
                  <span style={styles.statusIcon} role="status" aria-label={t('settings_replaced')} title={t('settings_replaced')}><Check size={13} color={color.successText} /></span>
                ) : !isCurrent && (
                  <IconButton label={t('a11y_updateList')} icon={<Save size={13} />} onClick={() => handleUpdatePreset(p.name)} />
                )}
                <IconButton tone="danger" label={t('a11y_deleteList')} icon={<Trash2 size={13} />} onClick={() => setConfirmDelete(p.name)} />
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
            <Button variant="primary" disabled={!presetName.trim()} onClick={handleSavePreset}>{t('settings_save')}</Button>
          </div>
          {confirmOverwrite && (
            <div style={{ ...styles.presetRow, marginTop: 6 }}>
              <span style={styles.confirmText}>{t('settings_replaceConfirm').replace('{name}', confirmOverwrite)}</span>
              <Button variant="primary" size="sm" onClick={handleSavePreset}>{t('settings_yes')}</Button>
              <Button variant="quiet" size="sm" onClick={() => setConfirmOverwrite(null)}>{t('settings_no')}</Button>
            </div>
          )}
        </section>

        {/* Quality */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_quality')}</SectionTitle>
          <div style={styles.rows}>
            <div>
              <Row label={t('settings_defaultQuality')}>
                <select style={styles.select} aria-label={t('settings_defaultQuality')} value={defaultQuality} onChange={e => handleSetDefaultQuality(e.target.value as Quality)}>
                  {/* A value saved by an older version (e.g. '720p30') stays listed so the select shows it. */}
                  {(QUALITIES.includes(defaultQuality) ? QUALITIES : [...QUALITIES, defaultQuality]).map(q => (
                    <option key={q} value={q}>{displayQuality(q, t)}</option>
                  ))}
                </select>
              </Row>
              <Hint style={styles.hintBelow}>{t('settings_defaultQualityHint')}</Hint>
            </div>
            <Row label={t('settings_rememberQuality')}>
              <Switch label={t('settings_rememberQuality')} checked={saveQualityState} onChange={async () => { const next = !saveQualityState; setSaveQualityState(next); await window.electronAPI.setSaveQualityState(next); }} />
            </Row>
            <div>
              <Row label={t('settings_qualityMemory')}>
                {/* The label may wrap; the count and the button never do. */}
                <Hint as="span" style={styles.noWrap}>{plural('settings_saved', qualityCount).replace('{n}', String(qualityCount))}</Hint>
                <Button variant="quiet" size="sm" style={styles.noWrap} onClick={handleClearStreamQualities} disabled={qualityCount === 0}>{t('settings_clearAll')}</Button>
              </Row>
              <Hint style={styles.hintBelow}>{t('settings_clearQualitiesHint')}</Hint>
            </div>
          </div>
        </section>

        {/* Audio */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_audio')}</SectionTitle>
          <Segmented<AudioMode>
            options={[{ value: 'multi', label: t('settings_audioMulti') }, { value: 'single', label: t('settings_audioSingle') }]}
            value={mode}
            onChange={handleSetAudioMode}
          />
          <Hint style={{ marginTop: 6 }}>{t(mode === 'multi' ? 'settings_audioMultiHint' : 'settings_audioSingleHint')}</Hint>
          <div style={{ marginTop: 12 }}>
            {/* Forgets the saved volumes only: playing streams keep theirs. */}
            <Row label={t('settings_volumeMemory')}>
              <Hint as="span" style={styles.noWrap}>{plural('settings_saved', volumeCount).replace('{n}', String(volumeCount))}</Hint>
              <Button variant="quiet" size="sm" style={styles.noWrap} aria-label={t('settings_clearVolumes')} title={t('settings_clearVolumes')}
                onClick={() => { void forgetChannelVolumes(); }} disabled={volumeCount === 0}>{t('settings_clearAll')}</Button>
            </Row>
            <Hint style={styles.hintBelow}>{t('settings_clearQualitiesHint')}</Hint>
          </div>
        </section>

        {/* Playback */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_playback')}</SectionTitle>
          <div style={styles.rows}>
            <div>
              <Row label={t('settings_lowLatency')}>
                <Switch label={t('settings_lowLatency')} checked={lowLatency} onChange={async () => { const next = !lowLatency; setLowLatency(next); await window.electronAPI.setLowLatency(next); }} />
              </Row>
              {lowLatency && <Hint style={styles.hintBelow}>{t('settings_lowLatencyHint')}</Hint>}
            </div>
            <div>
              <Row label={t('settings_catchUp')}>
                <Switch label={t('settings_catchUp')} checked={catchUp} onChange={async () => { const next = !catchUp; setCatchUp(next); await window.electronAPI.setCatchUp(next); }} />
              </Row>
              <Hint style={styles.hintBelow}>{t('settings_catchUpHint')}</Hint>
            </div>
            <div>
              {/* Four options do not fit beside the label in the 300 px drawer: the control goes below it. */}
              <div style={{ color: color.textSecondary, fontSize: fontSize.md, marginBottom: 6 }}>{t('settings_minAutoQuality')}</div>
              <Segmented<MinAutoQuality>
                label={t('settings_minAutoQuality')}
                options={MIN_AUTO_QUALITIES.map(q => ({ value: q, label: q === 'any' ? t('settings_minAutoQualityAny') : q }))}
                value={minAutoQuality}
                onChange={(next) => { setMinAutoQuality(next); void window.electronAPI.setMinAutoQuality(next); }}
              />
              <Hint style={styles.hintBelow}>{t('settings_minAutoQualityHint')}</Hint>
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
                  <Hint as="span">{t('settings_restartRequired')}</Hint>
                  {/* With an update downloaded, the restart installs it: show the installing card. */}
                  <Button variant="quiet" size="sm" onClick={() => { if (updateReady) void installUpdate(); else window.electronAPI.restartApp(); }}>
                    {t('settings_restartNow')}
                  </Button>
                </div>
              ) : (
                <Hint style={styles.hintBelow}>{t('settings_hardwareAccelHint')}</Hint>
              )}
            </div>
          </div>
        </section>

        {/* On restart */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_onRestart')}</SectionTitle>
          <Row label={t('settings_savePause')}>
            <Switch label={t('settings_savePause')} checked={savePauseState} onChange={async () => { const next = !savePauseState; setSavePauseState(next); await window.electronAPI.setSavePauseState(next); }} />
          </Row>
        </section>

        {/* Account */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_account')}</SectionTitle>
          {auth ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: color.textSecondary, fontSize: fontSize.md, flex: 1 }}>{auth.username}</span>
              <Button variant="quiet" size="sm" onClick={handleLogout}>{t('settings_logout')}</Button>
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
                  {copied === 'code' ? <Check size={16} color={color.successText} /> : <Copy size={16} />}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <Button
                  variant="primary"
                  style={{ ...styles.twitchBtn, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  onClick={() => window.electronAPI.openExternal(deviceLogin.verificationUri)}
                >
                  <ExternalLink size={14} />
                  {t('settings_deviceCodeOpen')}
                </Button>
                <button
                  style={styles.copyBtn}
                  onClick={() => handleCopy('link', deviceLogin.verificationUri)}
                  title={copied === 'link' ? t('settings_copied') : t('settings_deviceCodeCopyLink')}
                  aria-label={t('settings_deviceCodeCopyLink')}
                >
                  {copied === 'link' ? <Check size={16} color={color.successText} /> : <Copy size={16} />}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <Hint as="span" style={{ flex: 1 }}>{t('settings_deviceCodeWaiting')}</Hint>
                <Button variant="quiet" size="sm" onClick={handleCancelLogin}>{t('settings_deviceCodeCancel')}</Button>
              </div>
            </>
          ) : (
            <>
              <p style={styles.desc}>{t('settings_connectTwitchDesc')}</p>
              {loginFailed && <p style={{ ...styles.desc, color: color.dangerText }}>{t('settings_loginFailed')}</p>}
              <Button variant="primary" style={styles.twitchBtn} onClick={handleLogin}>{t('settings_connectTwitch')}</Button>
            </>
          )}
        </section>

        {/* Language */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_language')}</SectionTitle>
          <Segmented<'en' | 'ru'>
            options={[{ value: 'en', label: 'EN' }, { value: 'ru', label: 'RU' }]}
            value={currentLocale}
            onChange={l => { window.electronAPI.setLocale(l); uiStore.getState().setLocale(l); }}
          />
        </section>

        {/* About: versions and release links (kept out of the top bar) */}
        <section style={styles.section}>
          <SectionTitle>{t('settings_about')}</SectionTitle>
          <div style={styles.rows}>
            <Row label={t('settings_appVersion')}>
              <span style={styles.versionText}>{appVersion ? `v${appVersion}` : '…'}</span>
            </Row>
            {updatedTo && updatedTo === appVersion && (
              <Hint style={{ ...styles.hintBelow, color: color.successText }}>{t('settings_updatedTo').replace('{version}', updatedTo)}</Hint>
            )}
            {updateInfo?.app && !coversAppUpdate(updateView) && (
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
              <Hint style={styles.hintBelow}>{t('topbar_updatingStreamlink').replace('{progress}', String(streamlinkStatus.progress ?? 0))}</Hint>
            )}
            {updateInfo?.streamlink && (
              <button style={styles.linkBtn} onClick={() => window.electronAPI.openExternal(updateInfo.streamlink!.releaseUrl)}>
                <ExternalLink size={12} />{t('settings_versionAvailable').replace('{version}', updateInfo.streamlink.latestVersion)}
              </button>
            )}
            <UpdateCheck status={updateView} />
          </div>
        </section>

      </div>
    </div>
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: zIndex.drawer },
  drawer: {
    position: 'absolute', right: 0, top: 0, bottom: 0, width: 300,
    background: color.bg, borderLeft: `1px solid ${color.divider}`,
    display: 'flex', flexDirection: 'column', overflowY: 'auto',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '12px 14px 12px 18px', borderBottom: `1px solid ${color.divider}`,
  },
  section: { padding: '12px 18px', borderBottom: `1px solid ${color.divider}` },
  rows: { display: 'flex', flexDirection: 'column', gap: 8 },
  noWrap: { whiteSpace: 'nowrap', flexShrink: 0 },
  select: { background: color.surface, border: `1px solid ${color.border}`, color: color.textSecondary, borderRadius: radius.md, padding: '4px 8px', fontSize: fontSize.sm },
  input: { background: color.surface, border: `1px solid ${color.border}`, color: color.white, borderRadius: radius.md, padding: '6px 10px', fontSize: fontSize.md },
  // Twitch's own purple for the Twitch login buttons.
  twitchBtn: { background: color.twitch, padding: '7px 14px', width: '100%' },
  hintBelow: { marginTop: 3 },
  copyBtn: { background: color.surface, border: `1px solid ${color.border}`, color: color.textSecondary, borderRadius: radius.md, width: 36, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' },
  deviceCode: { fontFamily: fontMono, fontSize: 22, fontWeight: 600, letterSpacing: 4, textAlign: 'center', color: color.white, background: color.bg, border: `1px solid ${color.border}`, borderRadius: radius.md, padding: '8px 0', marginBottom: 10, userSelect: 'text' },
  desc: { color: color.textMuted, fontSize: fontSize.sm, margin: '0 0 10px', lineHeight: '1.5' },
  // Same box as an IconButton, so the row does not shift when the checkmark replaces Save.
  statusIcon: { width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  buttonRow: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  rowButton: { flex: '1 1 auto' },
  confirmText: { flex: 1, color: color.textSecondary, fontSize: fontSize.md, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  versionText: { color: color.textTertiary, fontSize: fontSize.sm, fontFamily: fontMono },
  linkBtn: { background: 'none', border: 'none', color: color.warning, cursor: 'pointer', padding: 0, fontSize: fontSize.sm, display: 'flex', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  presetRow: { display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 },
  presetDot: { width: 7, height: 7, borderRadius: '50%', flexShrink: 0 },
  presetLoadBtn: { flex: 1, background: color.surface, border: `1px solid ${color.border}`, color: color.textSecondary, borderRadius: radius.md, padding: '5px 10px', cursor: 'pointer', fontSize: fontSize.md, textAlign: 'left' },
};
