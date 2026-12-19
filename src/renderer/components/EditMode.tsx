import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { MAX_SLOTS } from '../../shared/types';
import { emptyTileToRemove, moveTile, removeOneTile, replaceTileChannel, setTileCount } from '../actions/edit';
import AddStreamPanel from './AddStreamPanel';
import { usePlural, useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** Which control of which row gets focus once the list has re-rendered. */
interface FocusTarget { row: number; control: 'up' | 'down' | 'name' }

export default function EditMode() {
  const t = useTranslation();
  const plural = usePlural();
  const { setEditMode } = uiStore();
  const { slotCount } = layoutStore();
  const { slots } = streamsStore();
  const [addingSlot, setAddingSlot] = useState<number | null>(null);
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Enter / Esc end the inline edit; the blur that follows must not commit again.
  const editDone = useRef(false);

  useEffect(() => {
    if (!focusTarget) return;
    const row = listRef.current?.querySelector(`[data-row="${focusTarget.row}"]`);
    // A move button that is now disabled (top or bottom row) hands focus to its partner.
    const pick = (control: string) => row?.querySelector<HTMLButtonElement>(`[data-control="${control}"]:not(:disabled)`);
    const partner = focusTarget.control === 'up' ? 'down' : 'up';
    (pick(focusTarget.control) ?? pick(partner))?.focus();
    setFocusTarget(null);
  }, [focusTarget, slots]);

  async function handleDone() {
    await window.electronAPI.exitEditMode();
    setEditMode(false);
  }

  /** Run one reorder / resize at a time: each is a sequence of IPC calls and store updates. */
  async function exclusive(work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try { await work(); } finally { busyRef.current = false; setBusy(false); }
  }

  function handleAddTile() {
    void exclusive(() => setTileCount(slotCount + 1));
  }

  function handleRemoveTile() {
    if (slotCount <= 1) return;
    // Every tile has a stream: removing one stops it, so ask first.
    if (emptyTileToRemove() === null) { setConfirmRemove(true); return; }
    void exclusive(() => removeOneTile());
  }

  function handleConfirmRemove(yes: boolean) {
    setConfirmRemove(false);
    if (yes) void exclusive(() => removeOneTile(true));
  }

  function handleMove(from: number, to: number, control: FocusTarget['control']) {
    void exclusive(async () => {
      await moveTile(from, to);
      setFocusTarget({ row: to, control });
    });
  }

  async function handleRemove(idx: number) {
    await window.electronAPI.removeStream(idx);
    streamsStore.getState().removeSlot(idx);
  }

  // Kept as one small function: the add entry point may open a different panel later.
  function handleAdd(idx: number) {
    setAddingSlot(idx);
  }

  function startEditing(idx: number) {
    editDone.current = false;
    setEditingSlot(idx);
  }

  function finishEditing(idx: number, value: string | null, refocus: boolean) {
    if (editDone.current) return;
    editDone.current = true;
    setEditingSlot(null);
    if (value !== null) void replaceTileChannel(idx, value);
    if (refocus) setFocusTarget({ row: idx, control: 'name' });
  }

  function handleDrop(to: number) {
    const from = dragFrom;
    setDragFrom(null);
    if (from === null || from === to) return;
    void exclusive(() => moveTile(from, to));
  }

  const active = slots.filter(s => s.channel).length;
  const lastChannel = slots[slots.length - 1]?.channel ?? '';

  return (
    <div style={styles.overlay}>
      <div style={styles.panel}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontSize: 18, fontWeight: 600 }}>{t('edit_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={handleDone}><X size={16} /></button>
        </div>

        <div style={styles.counter}>
          <button style={styles.counterBtn} aria-label={t('a11y_removeSlot')} title={t('a11y_removeSlot')} disabled={slotCount <= 1} onClick={handleRemoveTile}><Minus size={16} /></button>
          <span style={styles.counterVal}>{plural('edit_slots', slotCount).replace('{n}', String(slotCount))}</span>
          <button style={styles.counterBtn} aria-label={t('a11y_addSlot')} title={t('a11y_addSlot')} disabled={slotCount >= MAX_SLOTS} onClick={handleAddTile}><Plus size={16} /></button>
        </div>

        {confirmRemove && (
          <div
            style={styles.confirm}
            role="group"
            aria-labelledby="edit-confirm-remove"
            // Esc answers No here instead of closing edit mode.
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); handleConfirmRemove(false); } }}
          >
            <span id="edit-confirm-remove" style={styles.confirmText}>
              {t('edit_confirmRemove').replace('{channel}', lastChannel)}
            </span>
            <button style={styles.confirmYes} onClick={() => handleConfirmRemove(true)}>{t('edit_yes')}</button>
            <button style={styles.confirmNo} autoFocus onClick={() => handleConfirmRemove(false)}>{t('edit_no')}</button>
          </div>
        )}

        <div style={styles.grid} ref={listRef}>
          {slots.map((slot, i) => {
            const n = String(i + 1);
            return (
              <div
                key={i}
                data-row={i}
                style={{ ...styles.slotCard, ...(dragFrom !== null && dragFrom !== i ? styles.dropTarget : {}) }}
                onDragOver={e => { if (dragFrom !== null) e.preventDefault(); }}
                onDrop={e => { e.preventDefault(); handleDrop(i); }}
              >
                <span
                  style={styles.dragHandle}
                  draggable={!busy}
                  title={t('edit_dragToReorder')}
                  aria-hidden="true"
                  data-drag-handle={i}
                  onDragStart={e => { e.dataTransfer.setData('text/plain', n); e.dataTransfer.effectAllowed = 'move'; setDragFrom(i); }}
                  onDragEnd={() => setDragFrom(null)}
                ><GripVertical size={14} /></span>

                {editingSlot === i ? (
                  <input
                    style={styles.nameInput}
                    aria-label={t('edit_channelInput').replace('{n}', n)}
                    defaultValue={slot.channel ?? ''}
                    autoFocus
                    onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => {
                      if (e.key === 'Enter') finishEditing(i, e.currentTarget.value, true);
                      else if (e.key === 'Escape') finishEditing(i, null, true);
                    }}
                    onBlur={e => finishEditing(i, e.currentTarget.value, false)}
                  />
                ) : slot.channel ? (
                  <button
                    style={styles.nameBtn}
                    data-control="name"
                    aria-label={t('edit_changeChannel').replace('{channel}', slot.channel)}
                    title={t('edit_changeChannel').replace('{channel}', slot.channel)}
                    onClick={() => startEditing(i)}
                  >{slot.channel}</button>
                ) : (
                  <span style={styles.slotName}>{t('edit_slotLabel').replace('{n}', n)}</span>
                )}

                <div style={styles.rowActions}>
                  <button
                    className="ssg-quiet-btn"
                    style={styles.iconBtn}
                    data-control="up"
                    aria-label={t('a11y_moveTileUp').replace('{n}', n)}
                    title={t('a11y_moveTileUp').replace('{n}', n)}
                    disabled={i === 0 || busy}
                    onClick={() => handleMove(i, i - 1, 'up')}
                  ><ChevronUp size={14} /></button>
                  <button
                    className="ssg-quiet-btn"
                    style={styles.iconBtn}
                    data-control="down"
                    aria-label={t('a11y_moveTileDown').replace('{n}', n)}
                    title={t('a11y_moveTileDown').replace('{n}', n)}
                    disabled={i === slots.length - 1 || busy}
                    onClick={() => handleMove(i, i + 1, 'down')}
                  ><ChevronDown size={14} /></button>
                  {slot.channel ? (
                    <button
                      className="ssg-quiet-btn ssg-quiet-remove"
                      style={styles.iconBtn}
                      aria-label={t('a11y_removeStream').replace('{channel}', slot.channel)}
                      title={t('a11y_removeStream').replace('{channel}', slot.channel)}
                      onClick={() => handleRemove(i)}
                    ><X size={14} /></button>
                  ) : (
                    <button
                      className="ssg-quiet-btn"
                      style={styles.iconBtn}
                      aria-label={t('a11y_addStream').replace('{n}', n)}
                      title={t('a11y_addStream').replace('{n}', n)}
                      onClick={() => handleAdd(i)}
                    ><Plus size={14} /></button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div style={styles.footer}>
          <span style={styles.statusText}>
            {t('edit_activeStatus').replace('{active}', String(active)).replace('{total}', String(slotCount))}
          </span>
        </div>
      </div>

      {addingSlot !== null && (
        <AddStreamPanel slotIndex={addingSlot} onClose={() => setAddingSlot(null)} />
      )}
    </div>
  );
}

export const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  panel: { background: '#111827', borderRadius: 10, padding: 24, width: 'min(480px, calc(100vw - 32px))', maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 16 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', padding: '0 2px', display: 'flex', alignItems: 'center' },
  counter: { display: 'flex', alignItems: 'center', gap: 12 },
  counterBtn: { background: '#1f2937', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  counterVal: { color: '#d1d5db', fontSize: 15, minWidth: 80, textAlign: 'center' },
  confirm: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: '#1f2937', borderRadius: 6, padding: '8px 12px' },
  confirmText: { color: '#f9fafb', fontSize: 13, flex: 1, minWidth: 0 },
  confirmYes: { background: '#dc2626', border: 'none', color: '#fff', borderRadius: 4, padding: '4px 12px', cursor: 'pointer', fontSize: 13 },
  confirmNo: { background: '#374151', border: 'none', color: '#f9fafb', borderRadius: 4, padding: '4px 12px', cursor: 'pointer', fontSize: 13 },
  grid: { display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0 },
  slotCard: { display: 'flex', alignItems: 'center', gap: 8, background: '#1f2937', borderRadius: 6, padding: '6px 8px', outline: '1px dashed transparent' },
  dropTarget: { outline: '1px dashed #4b5563' },
  dragHandle: { color: '#6b7280', cursor: 'grab', display: 'flex', alignItems: 'center' },
  slotName: { color: '#6b7280', fontSize: 13, flex: 1, minWidth: 0 },
  nameBtn: { background: 'none', border: 'none', color: '#d1d5db', fontSize: 13, padding: '2px 4px', margin: '0 -4px', borderRadius: 4, cursor: 'text', textAlign: 'left', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  nameInput: { flex: 1, minWidth: 0, background: '#111827', border: '1px solid #374151', color: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 13 },
  rowActions: { display: 'flex', alignItems: 'center', gap: 2 },
  iconBtn: { border: 'none', borderRadius: 4, width: 26, height: 26, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  statusText: { color: '#6b7280', fontSize: 12 },
};
