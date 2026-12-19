import React, { useState } from 'react';
import { X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { applySlotsAndStreams } from '../actions/apply-preset';
import { Preset, MAX_SLOTS } from '../../shared/types';
import { usePlural, useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props { onClose: () => void; }

function parseChannel(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/(?:https?:\/\/)?(?:www\.)?twitch\.tv\/([a-zA-Z0-9_]+)/);
  return (match ? match[1] : trimmed).toLowerCase();
}

export default function ImportPresetModal({ onClose }: Props) {
  const t = useTranslation();
  const plural = usePlural();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [trimExtra, setTrimExtra] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function getStreams(): string[] {
    return text.split('\n').map(parseChannel).filter(Boolean);
  }

  async function handleImport() {
    const streams = getStreams();
    const trimmedName = name.trim();
    /* istanbul ignore next */
    if (!trimmedName) { setError(t('modal_errorName')); return; }
    /* istanbul ignore next */
    if (streams.length < 1) { setError(t('modal_errorMin')); return; }
    /* istanbul ignore next */
    if (streams.length > MAX_SLOTS) { setError(t('modal_errorMax').replace('{max}', String(MAX_SLOTS))); return; }

    const { slotCount: currentCount } = layoutStore.getState();
    const { presets, setPresets, setSettingsOpen } = uiStore.getState();

    const newCount = trimExtra ? streams.length : Math.max(streams.length, currentCount);
    const preset: Preset = { name: trimmedName, streams, slotCount: streams.length };

    await window.electronAPI.savePreset(preset);
    setPresets([...presets.filter(p => p.name !== trimmedName), preset]);

    // Extra slots kept after the imported streams start empty, like the saved preset.
    await applySlotsAndStreams(newCount, streams);

    setSettingsOpen(false);
    onClose();
  }

  const streams = getStreams();
  const count = streams.length;
  const tooMany = count > MAX_SLOTS;
  const canImport = name.trim().length > 0 && count >= 1 && !tooMany;

  function countHint(): string {
    if (count === 0) return t('modal_noStreams');
    const base = plural('modal_streamCount', count).replace('{n}', String(count));
    return tooMany ? base + ' ' + t('modal_tooMany').replace('{max}', String(MAX_SLOTS)) : base;
  }

  return (
    <div style={styles.backdrop} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600, fontSize: 15 }}>{t('modal_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={onClose}><X size={16} /></button>
        </div>

        <div style={styles.field}>
          <label style={styles.label}>{t('modal_presetName')}</label>
          <input
            style={styles.input}
            placeholder={t('modal_presetNamePlaceholder')}
            value={name}
            onChange={e => { setName(e.target.value); setError(null); }}
            autoFocus
          />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>{t('modal_streamsLabel')}</label>
          <textarea
            style={styles.textarea}
            placeholder={'nuke73\nhttps://www.twitch.tv/negativ4k\nknjazevdesu'}
            value={text}
            onChange={e => { setText(e.target.value); setError(null); }}
            rows={8}
          />
          <span style={{ ...styles.hint, ...(tooMany ? { color: '#ef4444' } : {}) }}>
            {countHint()}
          </span>
        </div>

        <label style={styles.checkRow}>
          <input
            type="checkbox"
            checked={trimExtra}
            onChange={e => setTrimExtra(e.target.checked)}
            style={{ accentColor: '#4f46e5', cursor: 'pointer', flexShrink: 0 }}
          />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={styles.checkLabel}>{t('modal_trimExtra')}</span>
            <span style={styles.checkHint}>{t('modal_trimExtraHint')}</span>
          </span>
        </label>

        { /* istanbul ignore next */
          error && <div style={styles.error}>{error}</div>
        }

        <div style={styles.footer}>
          <button style={styles.cancelBtn} onClick={onClose}>{t('modal_cancel')}</button>
          <button
            style={{ ...styles.importBtn, ...(!canImport ? styles.disabled : {}) }}
            onClick={handleImport}
            disabled={!canImport}
          >
            {t('modal_importLoad')}
          </button>
        </div>
      </div>
    </div>
  );
}

export const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 350, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modal: { background: '#111827', borderRadius: 10, padding: 24, width: 'min(420px, calc(100vw - 32px))', maxHeight: '80vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.5)', border: '1px solid #1f2937' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 },
  input: { background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '8px 10px', fontSize: 13 },
  textarea: { background: '#1f2937', border: '1px solid #374151', color: '#fff', borderRadius: 6, padding: '8px 10px', fontSize: 13, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 },
  hint: { color: '#4b5563', fontSize: 12 },
  checkRow: { display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' },
  checkLabel: { color: '#d1d5db', fontSize: 13 },
  checkHint: { color: '#4b5563', fontSize: 12, lineHeight: 1.4 },
  error: { color: '#ef4444', fontSize: 13 },
  footer: { display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 4 },
  cancelBtn: { background: '#374151', border: 'none', color: '#d1d5db', borderRadius: 6, padding: '7px 16px', cursor: 'pointer', fontSize: 13 },
  importBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '7px 16px', cursor: 'pointer', fontSize: 13, fontWeight: 600 },
  disabled: { opacity: 0.4, cursor: 'not-allowed' },
};
