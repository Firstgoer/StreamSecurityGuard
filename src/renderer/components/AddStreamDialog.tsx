import React from 'react';
import { uiStore } from '../store/ui-store';
import { tileElement } from '../actions/tiles';
import { useTranslation } from '../hooks/useTranslation';
import AddStreamPanel from './AddStreamPanel';

/**
 * The Add stream panel on its own, for one tile: opened by clicking an empty tile, Enter on a
 * focused empty tile, or the A key. Unlike edit mode it pauses nothing and leaves the main tile
 * as it is. Closing it (Esc, backdrop click, the panel's close button or adding) puts focus back
 * on the tile.
 */
export default function AddStreamDialog({ slotIndex }: { slotIndex: number }) {
  const t = useTranslation();

  function close() {
    uiStore.getState().setAddStreamSlot(null);
    tileElement(slotIndex)?.focus();
  }

  return (
    <div style={styles.backdrop} onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('addStream_title')}
        style={styles.box}
        onClick={e => e.stopPropagation()}
      >
        <AddStreamPanel slotIndex={slotIndex} onClose={close} />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  // AddStreamPanel fills its parent (position: absolute; inset: 0).
  box: { position: 'relative', width: 'min(480px, 90vw)', height: 'min(560px, 85vh)' },
};
