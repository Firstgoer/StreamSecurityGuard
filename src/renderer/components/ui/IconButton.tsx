import React from 'react';
import { radius } from './tokens';

export type IconButtonTone = 'default' | 'accent' | 'danger';
export type IconButtonSize = 'sm' | 'md';

type Props = Omit<React.ComponentProps<'button'>, 'aria-label' | 'title' | 'children'> & {
  /** Read by screen readers. Required: the button shows only an icon. */
  label: string;
  /** Tooltip; defaults to `label`. */
  title?: string;
  icon: React.ReactNode;
  /** ghost: no fill until hovered. solid: filled square (e.g. the − / + steppers). */
  variant?: 'ghost' | 'solid';
  /** accent: indigo icon (an "on" toggle, a confirm). danger: turns red on hover/focus (remove, delete). */
  tone?: IconButtonTone;
  size?: IconButtonSize;
};

const SIZES: Record<IconButtonSize, number> = { sm: 26, md: 32 };

/**
 * An icon-only button with aria-label and title. Colours come from the `ssg-quiet-btn` /
 * `ssg-solid-btn` classes in `src/index.html` (inline colours would beat `:hover`).
 */
export default function IconButton({ label, title, icon, variant = 'ghost', tone = 'default', size = 'sm', type = 'button', className, style, ...rest }: Props) {
  const classes = [
    variant === 'solid' ? 'ssg-solid-btn' : 'ssg-quiet-btn',
    tone === 'danger' && 'ssg-quiet-remove',
    tone === 'accent' && 'ssg-quiet-accent',
    className,
  ].filter(Boolean).join(' ');
  const box = SIZES[size];
  return (
    <button
      type={type}
      className={classes}
      aria-label={label}
      title={title ?? label}
      style={{
        border: 'none', borderRadius: radius.sm, padding: 0, width: box, height: box, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
        ...(variant === 'solid' ? { borderRadius: radius.md } : {}),
        ...style,
      }}
      {...rest}
    >{icon}</button>
  );
}
