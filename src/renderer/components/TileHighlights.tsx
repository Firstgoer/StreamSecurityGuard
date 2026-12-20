import React from 'react';
import { uiStore } from '../store/ui-store';
import type { SlotBounds } from '../../shared/types';
import { zIndex } from './ui';

/**
 * Brief outlines around the tiles a top bar count points at (actions/highlight.ts). Drawn by the
 * UI shell over the tiles' edges only, never filling the video, and never catching the pointer.
 */
export default function TileHighlights({ slots }: { slots: readonly SlotBounds[] }) {
  const highlight = uiStore(s => s.highlightSlots);
  if (highlight.length === 0) return null;
  return (
    <>
      {highlight.map(i => {
        const b = slots[i];
        if (!b) return null;
        return (
          <div
            key={i}
            data-testid={`tile-highlight-${i}`}
            className="ssg-tile-highlight"
            style={{ position: 'absolute', left: b.x, top: b.y, width: b.width, height: b.height, pointerEvents: 'none', zIndex: zIndex.magnifier }}
          />
        );
      })}
    </>
  );
}
