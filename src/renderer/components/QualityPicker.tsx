import React from 'react';
import { Quality, SlotBounds, qualityChoices } from '../../shared/types';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';
import { useTranslation } from '../hooks/useTranslation';
import { displayQuality } from '../display-quality';
import { color, fontSize, radius, zIndex } from './ui';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props {
  slotIndex: number;
  currentQuality: Quality;
  channel: string;
  isMain: boolean;
  slotBounds: SlotBounds;
  onClose: () => void;
}

const ITEM_HEIGHT = 30;

export default function QualityPicker({ slotIndex, currentQuality, channel, isMain, slotBounds, onClose }: Props) {
  const t = useTranslation();
  const availableQualities = streamsStore(s => s.slots[slotIndex]?.availableQualities);
  // What Auto / Match tile size is playing right now, shown on its row ("Auto · 720p60").
  const playingLevel = streamsStore(s => s.slots[slotIndex]?.playingLevel ?? null);
  // Auto, Match tile size, Best, the channel's renditions (the usual ones until known), Worst.
  const qualities = qualityChoices(availableQualities ?? null);
  const loading = availableQualities === null;
  const pickerHeight = qualities.length * ITEM_HEIGHT + 8;

  function pick(q: Quality) {
    window.electronAPI.setQuality(slotIndex, channel, q);
    if (uiStore.getState().saveQualityState) {
      window.electronAPI.setStreamQuality(channel, q);
      uiStore.getState().saveStreamQuality(channel, q);
    }
    streamsStore.getState().setQuality(slotIndex, q);
    onClose();
  }

  const buttonBarHeight = isMain ? 70 : 48;
  const rightOffset = isMain ? 16 : 8;
  // Open upward if there's enough room above the button bar in window coords.
  const pickerTopIfUpward = slotBounds.y + slotBounds.height - buttonBarHeight - pickerHeight;
  const openUpward = pickerTopIfUpward >= 40;
  const popoverStyle: React.CSSProperties = {
    position: 'absolute',
    right: rightOffset,
    ...(openUpward
      ? { bottom: buttonBarHeight }
      : { top: slotBounds.height - buttonBarHeight + 4 }),
    background: color.bg, border: `1px solid ${color.border}`, borderRadius: radius.md,
    display: 'flex', flexDirection: 'column', minWidth: 100, zIndex: zIndex.popover,
  };

  return (
    <div
      role="group"
      data-quality-picker
      aria-label={t('a11y_quality')}
      aria-busy={loading}
      style={{ ...popoverStyle, opacity: loading ? 0.65 : 1, transition: 'opacity 0.15s' }}
      onClick={e => e.stopPropagation()}
    >
      {qualities.map(q => (
        <button
          key={q}
          style={{ ...styles.item, ...(q === currentQuality ? styles.active : {}) }}
          aria-pressed={q === currentQuality}
          onClick={() => pick(q)}
        >
          {displayQuality(q, t)}
          {q === currentQuality && (q === 'auto' || q === 'match') && playingLevel && (
            <span data-rendition style={styles.rendition}> · {playingLevel}</span>
          )}
        </button>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  item: {
    background: 'none', border: 'none', color: color.textSecondary,
    padding: '6px 12px', textAlign: 'left', cursor: 'pointer', fontSize: fontSize.md, whiteSpace: 'nowrap',
  },
  active: { color: '#6366f1', fontWeight: 600 },
  rendition: { color: color.textTertiary, fontWeight: 400 },
};
