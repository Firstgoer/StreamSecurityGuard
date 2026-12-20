import type React from 'react';
import { MODAL_PADDING, color, fontSize, radius } from '../ui';

/**
 * A centred dialog, never the whole window. Inside a tab only the content (`panelBody`) scrolls;
 * the action row (`panelFooter`: Add button, grow notice) stays pinned at the bottom.
 */
export const ADD_STREAMS_SIZE = { width: 520, maxHeight: 'min(640px, calc(100vh - 32px))' };

export const styles: Record<string, React.CSSProperties> = {
  tablist: { display: 'flex', gap: 4, padding: `12px ${MODAL_PADDING}px 0`, borderBottom: `1px solid ${color.divider}` },
  tab: { background: 'none', border: 'none', borderBottom: '2px solid transparent', color: color.textTertiary, cursor: 'pointer', padding: '6px 10px 8px', fontSize: fontSize.md },
  tabSelected: { color: color.textPrimary, borderBottomColor: '#6366f1' },
  panel: { flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' },
  panelBody: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: MODAL_PADDING, display: 'flex', flexDirection: 'column', gap: 14 },
  panelFooter: { flexShrink: 0, padding: `12px ${MODAL_PADDING}px ${MODAL_PADDING}px`, borderTop: `1px solid ${color.divider}`, display: 'flex', flexDirection: 'column', gap: 10 },
  footerHint: { padding: `0 ${MODAL_PADDING}px 16px` },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { color: color.textTertiary, fontSize: fontSize.sm },
  row: { display: 'flex', gap: 8 },
  input: { flex: 1, background: color.surface, border: `1px solid ${color.border}`, color: color.white, borderRadius: radius.md, padding: '8px 10px', fontSize: fontSize.md },
  inputInvalid: { borderColor: '#ef4444' },
  textarea: { background: color.surface, border: `1px solid ${color.border}`, color: color.white, borderRadius: radius.md, padding: '8px 10px', fontSize: fontSize.md, resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 },
  error: { color: color.dangerText, fontSize: fontSize.sm },
  notice: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', color: color.warningText, fontSize: fontSize.sm },
  list: { display: 'flex', flexDirection: 'column', gap: 4 },
  item: { display: 'flex', alignItems: 'center', gap: 10, background: color.surface, borderRadius: radius.md, padding: '7px 10px', cursor: 'pointer', fontSize: fontSize.md, color: '#e5e7eb' },
  itemDisabled: { cursor: 'default', opacity: 0.55 },
  itemText: { display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 },
  itemName: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  itemMeta: { color: color.textTertiary, fontSize: fontSize.xs, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  onScreenTag: { color: color.textTertiary, fontSize: fontSize.xs, border: `1px solid ${color.border}`, borderRadius: radius.sm, padding: '1px 6px', whiteSpace: 'nowrap' },
  actions: { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  checkRow: { display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' },
  checkLabel: { color: color.textSecondary, fontSize: fontSize.md },
  checkbox: { accentColor: color.accent, cursor: 'pointer', flexShrink: 0 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { border: `1px solid ${color.border}`, borderRadius: radius.pill, padding: '3px 10px', fontSize: fontSize.sm, cursor: 'pointer' },
  preview: { position: 'fixed', width: 192, height: 108, borderRadius: radius.md, border: `1px solid ${color.border}`, background: color.bg, objectFit: 'cover', pointerEvents: 'none', zIndex: 1, boxShadow: '0 6px 20px rgba(0,0,0,0.5)' },
};
