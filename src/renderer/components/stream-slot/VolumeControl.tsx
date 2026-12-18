import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { SlotBounds } from '../../../shared/types';

interface Props {
  muted: boolean;
  /** Accessible name and tooltip of the mute button ("Mute" / "Unmute"). */
  muteLabel: string;
  /** Accessible name of the volume slider. */
  volumeLabel: string;
  volume: number;
  isMain: boolean;
  /** The tile's bounds in window coordinates, to decide whether the slider opens up or down. */
  bounds: SlotBounds;
  buttonStyle: React.CSSProperties;
  iconSize: number;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
}

// Slider height (80) + vertical padding (8 top + 8 bottom).
const VOLUME_POPUP_HEIGHT = 96;

/** Mute button of a tile, with a vertical volume slider that pops up while it is hovered. */
export default function VolumeControl({ muted, muteLabel, volumeLabel, volume, isMain, bounds, buttonStyle, iconSize, onToggleMute, onVolumeChange }: Props) {
  const [mouseOver, setMouseOver] = useState(false);
  // Keyboard users reach the slider by tabbing from the mute button.
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const hovered = mouseOver || keyboardFocus;

  // Same window-edge logic as QualityPicker: open upward only if the popup top
  // would land at least 40px below the window top, otherwise flip to downward.
  const buttonBarHeight = isMain ? 70 : 48;
  const popupTopIfUpward = bounds.y + bounds.height - buttonBarHeight - VOLUME_POPUP_HEIGHT;
  const openUpward = popupTopIfUpward >= 40;
  const popupStyle: React.CSSProperties = {
    ...styles.volumePopup,
    ...(openUpward ? { bottom: '100%' } : { top: '100%' }),
  };

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => setMouseOver(true)}
      onMouseLeave={() => setMouseOver(false)}
      onFocus={e => setKeyboardFocus((e.target as HTMLElement).matches(':focus-visible'))}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKeyboardFocus(false); }}
    >
      <button style={buttonStyle} aria-label={muteLabel} title={muteLabel} onClick={e => { e.stopPropagation(); onToggleMute(); }}>
        {muted ? <VolumeX size={iconSize} /> : <Volume2 size={iconSize} />}
      </button>
      {hovered && (
        <div style={popupStyle} onClick={e => e.stopPropagation()}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label={volumeLabel}
            title={volumeLabel}
            onChange={e => onVolumeChange(parseFloat(e.target.value))}
            style={styles.slider}
          />
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  volumePopup: {
    position: 'absolute',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(0,0,0,0.8)',
    borderRadius: 6,
    padding: '8px 4px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    zIndex: 200,
  },
  slider: {
    writingMode: 'vertical-lr',
    direction: 'rtl',
    width: 28,
    height: 80,
    cursor: 'pointer',
    accentColor: '#818cf8',
  },
};
