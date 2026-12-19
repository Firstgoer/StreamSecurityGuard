import React from 'react';
import { color, fontSize, radius } from './tokens';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface Props<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers (role="group"). */
  label?: string;
  style?: React.CSSProperties;
}

/** A row of joined buttons, one of them pressed (aria-pressed). Fills its container's width. */
export default function Segmented<T extends string>({ options, value, onChange, label, style }: Props<T>) {
  return (
    <div role={label ? 'group' : undefined} aria-label={label} style={{ ...styles.group, ...style }}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          style={{
            ...styles.button,
            ...(i === options.length - 1 ? { borderRight: 'none' } : {}),
            ...(o.value === value ? styles.active : {}),
          }}
          onClick={() => onChange(o.value)}
        >{o.label}</button>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  group: { display: 'flex', width: '100%', borderRadius: radius.md, overflow: 'hidden', border: `1px solid ${color.border}` },
  button: {
    flex: 1, background: color.surface, border: 'none', borderRight: `1px solid ${color.border}`, color: color.textTertiary,
    padding: '4px 12px', cursor: 'pointer', fontSize: fontSize.sm, lineHeight: '18px',
  },
  active: { background: color.accent, color: color.white },
};
