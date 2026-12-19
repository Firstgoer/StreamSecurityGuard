import React, { useState } from 'react';
import { Minus, Plus, Tv, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { computeLayout, isChatShown, toBoundsMap } from '../layout/compute-layout';
import { MAX_SLOTS } from '../../shared/types';
import AddStreamPanel from './AddStreamPanel';
import { usePlural, useTranslation } from '../hooks/useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

export default function EditMode() {
  const t = useTranslation();
  const plural = usePlural();
  const { setEditMode } = uiStore();
  const { slotCount, mainSlot, setSlotCount, setMainSlot } = layoutStore();
  const { slots } = streamsStore();
  const [addingSlot, setAddingSlot] = useState<number | null>(null);

  async function handleDone() {
    await window.electronAPI.exitEditMode();
    setEditMode(false);
  }

  async function handleSlotCountChange(delta: number) {
    const next = Math.max(1, Math.min(MAX_SLOTS, slotCount + delta));
    if (next === slotCount) return;
    const removedSlots: number[] = [];
    for (let i = next; i < slotCount; i++) removedSlots.push(i);
    const nextMain = mainSlot !== null && mainSlot < next ? mainSlot : null;
    const { windowWidth, windowHeight } = layoutStore.getState();
    const { chatOpen } = uiStore.getState();
    const nextMainChannel = nextMain !== null ? (slots[nextMain]?.channel ?? null) : null;
    const layout = computeLayout({
      slotCount: next, mainSlot: nextMain, windowWidth, windowHeight,
      chatOpen: isChatShown(chatOpen, nextMainChannel),
    });
    // Documented order: main-side bounds + view teardown, then layoutStore, then streamsStore.
    await window.electronAPI.setSlotCount(toBoundsMap(layout), removedSlots);
    setSlotCount(next);
    if (nextMain !== mainSlot) setMainSlot(null);
    streamsStore.getState().setSlotCount(next);
  }

  async function handleRemove(idx: number) {
    await window.electronAPI.removeStream(idx);
    streamsStore.getState().removeSlot(idx);
  }

  const active = slots.filter(s => s.channel).length;

  return (
    <div style={styles.overlay}>
      <div style={styles.panel}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontSize: 18, fontWeight: 600 }}>{t('edit_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={handleDone}><X size={16} /></button>
        </div>

        <div style={styles.counter}>
          <button style={styles.counterBtn} aria-label={t('a11y_removeSlot')} title={t('a11y_removeSlot')} onClick={() => handleSlotCountChange(-1)}><Minus size={16} /></button>
          <span style={styles.counterVal}>{plural('edit_slots', slotCount).replace('{n}', String(slotCount))}</span>
          <button style={styles.counterBtn} aria-label={t('a11y_addSlot')} title={t('a11y_addSlot')} onClick={() => handleSlotCountChange(1)}><Plus size={16} /></button>
        </div>

        <div style={styles.grid}>
          {slots.map((slot, i) => (
            <div key={i} style={styles.slotCard}>
              <div style={styles.slotName}>{slot.channel ?? t('edit_slotLabel').replace('{n}', String(i + 1))}</div>
              {slot.channel ? (
                <button
                  style={styles.removeBtn}
                  aria-label={t('a11y_removeStream').replace('{channel}', slot.channel)}
                  title={t('a11y_removeStream').replace('{channel}', slot.channel)}
                  onClick={() => handleRemove(i)}
                ><X size={13} /></button>
              ) : (
                <button
                  style={styles.addBtn}
                  aria-label={t('a11y_addStream').replace('{n}', String(i + 1))}
                  title={t('a11y_addStream').replace('{n}', String(i + 1))}
                  onClick={() => setAddingSlot(i)}
                ><Tv size={13} /></button>
              )}
            </div>
          ))}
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
  grid: { display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto', minHeight: 0 },
  slotCard: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#1f2937', borderRadius: 6, padding: '8px 12px' },
  slotName: { color: '#d1d5db', fontSize: 13 },
  removeBtn: { background: '#dc2626', border: 'none', color: '#fff', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  addBtn: { background: '#1d4ed8', border: 'none', color: '#fff', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  statusText: { color: '#6b7280', fontSize: 12 },
};
