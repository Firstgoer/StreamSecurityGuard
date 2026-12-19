import React, { useState } from 'react';
import { uiStore } from '../../store/ui-store';
import { layoutStore } from '../../store/layout-store';
import { applySlotsAndStreams } from '../../actions/apply-preset';
import { channelFromInput, isValidChannel } from '../../channel-input';
import { Preset, MAX_SLOTS } from '../../../shared/types';
import { usePlural, useTranslation } from '../../hooks/useTranslation';
import { styles } from './styles';
import { Button, Hint } from '../ui';

import type { ElectronAPI } from '../../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props { onDone: () => void; }

/**
 * Paste a list of channels (names or Twitch links, one per line) and switch to it. The list name
 * is optional: without one the list is only loaded ("Load"), with one it is also saved to
 * Settings > Lists ("Save & load").
 */
export default function PasteListTab({ onDone }: Props) {
  const t = useTranslation();
  const plural = usePlural();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [trimExtra, setTrimExtra] = useState(false);

  const lines = text.split('\n').map(channelFromInput).filter(Boolean);
  const streams = lines.filter(isValidChannel);
  const invalid = lines.filter(l => !isValidChannel(l));
  const count = streams.length;
  const tooMany = count > MAX_SLOTS;
  const trimmedName = name.trim();
  const canLoad = count >= 1 && !tooMany && invalid.length === 0;

  async function load() {
    if (!canLoad) return;
    const { slotCount: currentCount } = layoutStore.getState();
    const { presets, setPresets, setSettingsOpen } = uiStore.getState();
    if (trimmedName) {
      const preset: Preset = { name: trimmedName, streams, slotCount: count };
      await window.electronAPI.savePreset(preset);
      setPresets([...presets.filter(p => p.name !== trimmedName), preset]);
    }
    // Extra tiles kept after the pasted streams start empty, like a loaded list.
    await applySlotsAndStreams(trimExtra ? count : Math.max(count, currentCount), streams);
    setSettingsOpen(false);
    onDone();
  }

  function countHint(): string {
    if (count === 0) return t('modal_noStreams');
    const base = plural('modal_streamCount', count).replace('{n}', String(count));
    return tooMany ? base + ' ' + t('modal_tooMany').replace('{max}', String(MAX_SLOTS)) : base;
  }

  return (
    <>
      <div style={styles.panelBody}>
        <div style={styles.field}>
          <label htmlFor="add-streams-list" style={styles.label}>{t('modal_streamsLabel')}</label>
          <textarea
            id="add-streams-list"
            data-autofocus
            style={styles.textarea}
            placeholder={'nuke73\nhttps://www.twitch.tv/negativ4k\nknjazevdesu'}
            value={text}
            aria-invalid={invalid.length > 0 || tooMany}
            aria-describedby="add-streams-list-hint"
            onChange={e => setText(e.target.value)}
            rows={8}
          />
          <Hint as="span" id="add-streams-list-hint" style={tooMany ? styles.error : undefined}>{countHint()}</Hint>
          {invalid.length > 0 && (
            <span role="alert" style={styles.error}>
              {plural('addStreams_errorLines', invalid.length).replace('{lines}', invalid.join(', '))}
            </span>
          )}
        </div>

        <div style={styles.field}>
          <label htmlFor="add-streams-list-name" style={styles.label}>{t('addStreams_listName')}</label>
          <input
            id="add-streams-list-name"
            style={styles.input}
            placeholder={t('modal_presetNamePlaceholder')}
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>

        <label style={styles.checkRow}>
          <input type="checkbox" checked={trimExtra} onChange={e => setTrimExtra(e.target.checked)} style={styles.checkbox} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={styles.checkLabel}>{t('modal_trimExtra')}</span>
            <Hint as="span">{t('modal_trimExtraHint')}</Hint>
          </span>
        </label>
      </div>

      <div style={styles.panelFooter} data-testid="add-streams-footer">
        <div style={styles.actions}>
          <Button variant="primary" disabled={!canLoad} onClick={load}>
            {trimmedName ? t('addStreams_saveLoad') : t('addStreams_load')}
          </Button>
        </div>
      </div>
    </>
  );
}
