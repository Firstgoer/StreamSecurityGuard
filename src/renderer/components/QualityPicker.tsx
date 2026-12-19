import React from 'react';
import { QUALITIES, Quality, SlotBounds } from '../../shared/types';
import { uiStore } from '../store/ui-store';
import { streamsStore } from '../store/streams-store';
import { useTranslation } from '../hooks/useTranslation';
import { displayQuality } from '../display-quality';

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

const PICKER_HEIGHT = QUALITIES.length * 30 + 8;

export default function QualityPicker({ slotIndex, currentQuality, channel, isMain, slotBounds, onClose }: Props) {
  const t = useTranslation();
  const availableQualities = streamsStore(s => s.slots[slotIndex]?.availableQualities);
  const qualities = availableQualities ?? QUALITIES;
  const loading = availableQualities === null;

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
  const pickerTopIfUpward = slotBounds.y + slotBounds.height - buttonBarHeight - PICKER_HEIGHT;
  const openUpward = pickerTopIfUpward >= 40;
  const popoverStyle: React.CSSProperties = {
    position: 'absolute',
    right: rightOffset,
    ...(openUpward
      ? { bottom: buttonBarHeight }
      : { top: slotBounds.height - buttonBarHeight + 4 }),
    background: '#111827', border: '1px solid #374151', borderRadius: 6,
    display: 'flex', flexDirection: 'column', minWidth: 100, zIndex: 200,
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
        </button>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  item: {
    background: 'none', border: 'none', color: '#d1d5db',
    padding: '6px 12px', textAlign: 'left', cursor: 'pointer', fontSize: 13,
  },
  active: { color: '#6366f1', fontWeight: 600 },
};
