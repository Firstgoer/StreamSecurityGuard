import { useEffect } from 'react';
import { streamsStore } from '../store/streams-store';
import { layoutStore } from '../store/layout-store';
import { uiStore } from '../store/ui-store';
import { windowTitle } from '../stream-counts';
import { useTranslation } from './useTranslation';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/**
 * Keeps the window title on what is on ("shroud — 6 live · 1 offline"), for the taskbar and
 * Alt+Tab. Sent only when the text changes, not on every delay report.
 */
export function useWindowTitle(): void {
  const t = useTranslation();
  const locale = uiStore(s => s.locale);
  const mainSlot = layoutStore(s => s.mainSlot);
  const title = streamsStore(s => windowTitle(s.slots, mainSlot, t, locale));
  useEffect(() => {
    document.title = title;
    window.electronAPI.setWindowTitle(title);
  }, [title]);
}
