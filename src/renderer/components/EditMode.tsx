import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { MAX_SLOTS } from '../../shared/types';
import { emptyTileToRemove, moveTile, removeOneTile, replaceTileChannel, setTileCount } from '../actions/edit';
import { usePlural, useTranslation } from '../hooks/useTranslation';
import { displayName } from '../display-name';
import { Button, Hint, IconButton, Modal, ModalBody, color, fontSize, radius, zIndex } from './ui';

/** Fits small windows: never wider than the window, and the tile list scrolls inside it. */
export const EDIT_SIZE = { width: 480, maxHeight: '80vh' };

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

  // The shared Add streams panel, for this tile; Esc there closes only the panel.
  function handleAdd(idx: number) {
    uiStore.getState().openAddStreams(idx);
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
  const lastSlot = slots[slots.length - 1];
  const lastChannel = lastSlot?.channel ? displayName(lastSlot.channel, lastSlot.meta) : '';

  return (
    // No backdrop close: edit mode ends with the close button, Esc or E (App).
    <Modal title={t('edit_title')} onClose={handleDone} zIndex={zIndex.editMode} {...EDIT_SIZE} closeOnBackdrop={false}>
      <ModalBody style={styles.body}>
        <div style={styles.counter}>
          <IconButton variant="solid" size="md" label={t('a11y_removeSlot')} icon={<Minus size={16} />} disabled={slotCount <= 1} onClick={handleRemoveTile} />
          <span style={styles.counterVal}>{plural('edit_slots', slotCount).replace('{n}', String(slotCount))}</span>
          <IconButton variant="solid" size="md" label={t('a11y_addSlot')} icon={<Plus size={16} />} disabled={slotCount >= MAX_SLOTS} onClick={handleAddTile} />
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
            <Button variant="danger" size="sm" onClick={() => handleConfirmRemove(true)}>{t('edit_yes')}</Button>
            <Button variant="quiet" size="sm" autoFocus onClick={() => handleConfirmRemove(false)}>{t('edit_no')}</Button>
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
                    aria-label={t('edit_changeChannel').replace('{channel}', displayName(slot.channel, slot.meta))}
                    title={t('edit_changeChannel').replace('{channel}', displayName(slot.channel, slot.meta))}
                    onClick={() => startEditing(i)}
                  >{displayName(slot.channel, slot.meta)}</button>
                ) : (
                  <span style={styles.slotName}>{t('edit_slotLabel').replace('{n}', n)}</span>
                )}

                <div style={styles.rowActions}>
                  <IconButton
                    data-control="up"
                    label={t('a11y_moveTileUp').replace('{n}', n)}
                    icon={<ChevronUp size={14} />}
                    disabled={i === 0 || busy}
                    onClick={() => handleMove(i, i - 1, 'up')}
                  />
                  <IconButton
                    data-control="down"
                    label={t('a11y_moveTileDown').replace('{n}', n)}
                    icon={<ChevronDown size={14} />}
                    disabled={i === slots.length - 1 || busy}
                    onClick={() => handleMove(i, i + 1, 'down')}
                  />
                  {slot.channel ? (
                    <IconButton
                      tone="danger"
                      label={t('a11y_removeStream').replace('{channel}', displayName(slot.channel, slot.meta))}
                      icon={<X size={14} />}
                      onClick={() => handleRemove(i)}
                    />
                  ) : (
                    <IconButton
                      label={t('a11y_addStream').replace('{n}', n)}
                      icon={<Plus size={14} />}
                      onClick={() => handleAdd(i)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <Hint>
          {t('edit_activeStatus').replace('{active}', String(active)).replace('{total}', String(slotCount))}
        </Hint>
      </ModalBody>
    </Modal>
  );
}

export const styles: Record<string, React.CSSProperties> = {
  // The body does not scroll itself: only the tile list does, so − / + stay in view.
  body: { overflowY: 'visible', gap: 16 },
  counter: { display: 'flex', alignItems: 'center', gap: 12 },
  counterVal: { color: color.textSecondary, fontSize: 15, minWidth: 80, textAlign: 'center' },
  confirm: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: color.surface, borderRadius: radius.md, padding: '8px 12px' },
  confirmText: { color: color.textPrimary, fontSize: fontSize.md, flex: 1, minWidth: 0 },
  grid: { display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0 },
  slotCard: { display: 'flex', alignItems: 'center', gap: 8, background: color.surface, borderRadius: radius.md, padding: '6px 8px', outline: '1px dashed transparent' },
  dropTarget: { outline: `1px dashed ${color.textDisabled}` },
  dragHandle: { color: color.textMuted, cursor: 'grab', display: 'flex', alignItems: 'center' },
  slotName: { color: color.textMuted, fontSize: fontSize.md, flex: 1, minWidth: 0 },
  nameBtn: { background: 'none', border: 'none', color: color.textSecondary, fontSize: fontSize.md, padding: '2px 4px', margin: '0 -4px', borderRadius: radius.sm, cursor: 'text', textAlign: 'left', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  nameInput: { flex: 1, minWidth: 0, background: color.bg, border: `1px solid ${color.border}`, color: color.white, borderRadius: radius.sm, padding: '2px 6px', fontSize: fontSize.md },
  rowActions: { display: 'flex', alignItems: 'center', gap: 2 },
};
