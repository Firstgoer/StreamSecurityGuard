import React from 'react';
import { color } from './tokens';

interface Props {
  checked: boolean;
  onChange: () => void;
  /** Accessible name (usually the text of the row it sits in). */
  label: string;
  disabled?: boolean;
}

/** On/off toggle. A real button with role="switch", so Tab, Space and Enter work. */
export default function Switch({ checked, onChange, label, disabled }: Props) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={onChange} style={{
      border: 'none', padding: 0,
      width: 36, height: 20, borderRadius: 10, flexShrink: 0,
      background: checked ? color.accent : color.border,
      cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1,
      position: 'relative', transition: 'background 0.2s',
    }}>
      <div style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 16, height: 16, borderRadius: '50%',
        background: color.white, transition: 'left 0.15s',
      }} />
    </button>
  );
}
