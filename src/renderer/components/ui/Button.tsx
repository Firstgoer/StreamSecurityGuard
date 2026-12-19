import React from 'react';
import { color, fontSize, radius } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'sm' | 'md';

type Props = React.ComponentProps<'button'> & {
  /** primary: the main action (indigo). secondary: outlined. quiet: grey fill. danger: destructive. */
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const VARIANTS: Record<ButtonVariant, React.CSSProperties> = {
  primary: { background: color.accent, color: color.white, border: 'none' },
  secondary: { background: color.surface, color: color.textSecondary, border: `1px solid ${color.border}` },
  quiet: { background: color.border, color: color.textSecondary, border: 'none' },
  danger: { background: color.danger, color: color.white, border: 'none' },
};

const SIZES: Record<ButtonSize, React.CSSProperties> = {
  sm: { padding: '4px 10px', fontSize: fontSize.sm },
  md: { padding: '6px 14px', fontSize: fontSize.md },
};

export function buttonStyle(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', disabled = false): React.CSSProperties {
  return {
    ...VARIANTS[variant],
    ...SIZES[size],
    borderRadius: radius.md,
    cursor: disabled ? 'default' : 'pointer',
    whiteSpace: 'nowrap',
    ...(disabled ? { opacity: 0.4 } : {}),
  };
}

/** A text button. `style` is merged last, for layout (flex, width) rather than new colours. */
export default function Button({ variant = 'secondary', size = 'md', type = 'button', disabled, style, ...rest }: Props) {
  return <button type={type} disabled={disabled} style={{ ...buttonStyle(variant, size, !!disabled), ...style }} {...rest} />;
}
