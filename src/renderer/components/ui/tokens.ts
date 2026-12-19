/**
 * Design tokens for the UI shell: the values the panels already used most, collected in one place.
 * Use them (and the primitives in this folder) for new UI instead of new hex codes and sizes.
 * Hover colours of the icon buttons live in `src/index.html` (`ssg-*` classes) so `:hover` can win.
 */

export const color = {
  /** Panels, dialogs and the Settings drawer. */
  bg: '#111827',
  /** Fields, list rows, outlined buttons: one step up from `bg`. */
  surface: '#1f2937',
  /** Borders of fields and outlined buttons; also filled quiet buttons and switch "off". */
  border: '#374151',
  /** Dividers between sections and around dialogs. */
  divider: '#1f2937',
  backdrop: 'rgba(0,0,0,0.7)',

  textPrimary: '#f9fafb',
  /** Body text, labels in rows. */
  textSecondary: '#d1d5db',
  /** Field labels, secondary descriptions. */
  textTertiary: '#9ca3af',
  /** Hints, section titles, quiet notes: the one hint grey. */
  textMuted: '#6b7280',
  textDisabled: '#4b5563',
  white: '#fff',

  accent: '#4f46e5',
  /** Accent used as text or an icon on a dark background (focus ring, "on" icons). */
  accentText: '#818cf8',
  danger: '#dc2626',
  dangerText: '#f87171',
  warning: '#f59e0b',
  warningText: '#fbbf24',
  success: '#22c55e',
  successText: '#4ade80',
  twitch: '#9146ff',
} as const;

export const space = { xxs: 2, xs: 4, sm: 6, md: 8, lg: 12, xl: 16, xxl: 20 } as const;

export const radius = { sm: 4, md: 6, lg: 10, pill: 999 } as const;

export const fontSize = {
  /** Section titles and small tags. */
  xs: 11,
  /** Hints, small buttons, field labels. */
  sm: 12,
  /** Body text and regular buttons. */
  md: 13,
  /** Dialog titles. */
  lg: 16,
} as const;

export const fontMono = 'ui-monospace, SFMono-Regular, Menlo, monospace';

/** Stacking order of the UI shell's layers. */
export const zIndex = {
  magnifier: 50,
  topBar: 100,
  popover: 200,
  drawer: 300,
  editMode: 400,
  addStreams: 450,
  help: 600,
  /** "Installing update…": over everything, until the app quits. */
  installingUpdate: 700,
} as const;
