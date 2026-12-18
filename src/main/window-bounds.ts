import { WindowBounds } from '../shared/types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RestoredWindow {
  /** Bounds to apply with `setBounds`, or null to keep the constructor's default (first launch). */
  bounds: Rect | null;
  maximized: boolean;
}

/** Size used when there is nothing usable to restore (matches the BrowserWindow constructor). */
export const DEFAULT_WINDOW_SIZE = { width: 1920, height: 1080 };

/** How much of the window must be on a display, in each direction, to count as usable. */
export const MIN_VISIBLE = 100;

function isFiniteRect(r: Rect): boolean {
  return [r.x, r.y, r.width, r.height].every(n => typeof n === 'number' && Number.isFinite(n))
    && r.width > 0 && r.height > 0;
}

/**
 * True when at least MIN_VISIBLE x MIN_VISIBLE of `rect` lies inside one work area and its top
 * edge (where the title bar is) is inside that work area too, so the user can grab and move it.
 */
export function isUsableOnDisplays(rect: Rect, workAreas: Rect[]): boolean {
  if (!isFiniteRect(rect)) return false;
  return workAreas.some(wa => {
    const left = Math.max(rect.x, wa.x);
    const right = Math.min(rect.x + rect.width, wa.x + wa.width);
    const top = Math.max(rect.y, wa.y);
    const bottom = Math.min(rect.y + rect.height, wa.y + wa.height);
    const topEdgeInside = rect.y >= wa.y && rect.y < wa.y + wa.height;
    return right - left >= MIN_VISIBLE && bottom - top >= MIN_VISIBLE && topEdgeInside;
  });
}

/** Default size (shrunk to fit if the work area is smaller), centred in `workArea`. */
export function centredDefault(workArea: Rect): Rect {
  const width = Math.min(DEFAULT_WINDOW_SIZE.width, workArea.width);
  const height = Math.min(DEFAULT_WINDOW_SIZE.height, workArea.height);
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2),
    width,
    height,
  };
}

/**
 * Decides where the window opens. Saved bounds are used only if they are still usable on the
 * current displays (a monitor may have been unplugged or rearranged since); otherwise the window
 * falls back to the default size centred on the primary display. The maximized flag is kept
 * either way, so a maximized window comes back maximized on whatever display it lands on.
 */
export function resolveWindowBounds(
  saved: WindowBounds | null,
  workAreas: Rect[],
  primaryWorkArea: Rect,
): RestoredWindow {
  if (!saved) return { bounds: null, maximized: false };
  const rect = { x: saved.x, y: saved.y, width: saved.width, height: saved.height };
  const bounds = isUsableOnDisplays(rect, workAreas) ? rect : centredDefault(primaryWorkArea);
  return { bounds, maximized: saved.isMaximized === true };
}
