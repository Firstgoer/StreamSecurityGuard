import React, { useState } from 'react';
import { uiStore } from '../store/ui-store';
import { layoutStore } from '../store/layout-store';
import { streamsStore } from '../store/streams-store';
import { MAX_SLOTS } from '../../shared/types';
import AddStreamPanel from './AddStreamPanel';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

export default function EditMode() {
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
    const removedSlots: number[] = [];
    for (let i = next; i < slotCount; i++) removedSlots.push(i);
    streamsStore.getState().setSlotCount(next);
    setSlotCount(next);
    if (mainSlot !== null && mainSlot >= next) setMainSlot(null);
    window.electronAPI.setSlotCount({}, removedSlots);
  }

  async function handleRemove(idx: number) {
    await window.electronAPI.removeStream(idx);
    streamsStore.getState().removeSlot(idx);
  }

  const active = slots.filter(s => s.channel).length;

  return (
    <div style={styles.overlay}>
      <div style={styles.panel}>
        <div style={styles.header}>Edit Streams</div>

        <div style={styles.counter}>
          <button style={styles.counterBtn} onClick={() => handleSlotCountChange(-1)}>−</button>
          <span style={styles.counterVal}>{slotCount} slots</span>
          <button style={styles.counterBtn} onClick={() => handleSlotCountChange(1)}>+</button>
        </div>

        <div style={styles.grid}>
          {slots.map((slot, i) => (
            <div key={i} style={styles.slotCard}>
              <div style={styles.slotName}>{slot.channel ?? `Slot ${i + 1}`}</div>
              {slot.channel ? (
                <button style={styles.removeBtn} onClick={() => handleRemove(i)}>✕</button>
              ) : (
                <button style={styles.addBtn} onClick={() => setAddingSlot(i)}>+</button>
              )}
            </div>
          ))}
        </div>

        <div style={styles.footer}>
          <span style={styles.statusText}>{active} active / {slotCount} configured</span>
          <button style={styles.doneBtn} onClick={handleDone}>Done</button>
        </div>
      </div>

      {addingSlot !== null && (
        <AddStreamPanel slotIndex={addingSlot} onClose={() => setAddingSlot(null)} />
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  panel: { background: '#111827', borderRadius: 10, padding: 24, width: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 16 },
  header: { color: '#f9fafb', fontSize: 18, fontWeight: 600 },
  counter: { display: 'flex', alignItems: 'center', gap: 12 },
  counterBtn: { background: '#1f2937', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: 6, cursor: 'pointer', fontSize: 18 },
  counterVal: { color: '#d1d5db', fontSize: 15, minWidth: 80, textAlign: 'center' },
  grid: { display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' },
  slotCard: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#1f2937', borderRadius: 6, padding: '8px 12px' },
  slotName: { color: '#d1d5db', fontSize: 13 },
  removeBtn: { background: '#dc2626', border: 'none', color: '#fff', borderRadius: 4, padding: '2px 8px', cursor: 'pointer' },
  addBtn: { background: '#1d4ed8', border: 'none', color: '#fff', borderRadius: 4, padding: '2px 8px', cursor: 'pointer' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  statusText: { color: '#6b7280', fontSize: 12 },
  doneBtn: { background: '#4f46e5', border: 'none', color: '#fff', borderRadius: 6, padding: '8px 20px', cursor: 'pointer', fontWeight: 600 },
};
