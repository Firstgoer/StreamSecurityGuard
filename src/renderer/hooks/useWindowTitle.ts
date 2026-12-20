import { useEffect, useRef, useState } from 'react';
import { streamsStore } from '../store/streams-store';
import { layoutStore } from '../store/layout-store';
import { uiStore } from '../store/ui-store';
import { latestBackLive, windowTitle } from '../stream-counts';
import { useTranslation } from './useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** How long "● <channel> is live" stays in the title of an unfocused window. */
export const BACK_LIVE_TITLE_MS = 8000;

/**
 * Keeps the window title on what is on ("shroud — 6 live · 1 offline"), for the taskbar and
 * Alt+Tab. Sent only when the text changes, not on every delay report. When a tile comes back
 * live while the window is not focused, the title says "● <channel> is live" for
 * BACK_LIVE_TITLE_MS (the latest one wins), then returns to the counts.
 */
export function useWindowTitle(): void {
  const t = useTranslation();
  const locale = uiStore(s => s.locale);
  const mainSlot = layoutStore(s => s.mainSlot);
  const normal = streamsStore(s => windowTitle(s.slots, mainSlot, t, locale));
  // "<stamp>\n<name>" of the newest back-live stamp, so the selector returns a string.
  const latest = streamsStore(s => { const b = latestBackLive(s.slots); return b ? `${b.at}\n${b.name}` : ''; });
  const seenAt = useRef<number>(Number(latest.split('\n')[0]) || 0);
  const [backLive, setBackLive] = useState<string | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useEffect(() => {
    if (!latest) return;
    const [atText, name] = latest.split('\n');
    const at = Number(atText);
    if (at <= seenAt.current) return;
    seenAt.current = at;
    if (document.hasFocus()) return;
    setBackLive(name);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; setBackLive(null); }, BACK_LIVE_TITLE_MS);
  }, [latest]);

  const title = backLive ? t('title_backLive').replace('{channel}', backLive) : normal;
  useEffect(() => {
    document.title = title;
    window.electronAPI.setWindowTitle(title);
  }, [title]);
}
