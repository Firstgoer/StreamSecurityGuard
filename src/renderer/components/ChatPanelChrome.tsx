import React, { useEffect, useRef } from 'react';
import { RotateCcw, SquareArrowOutUpRight, X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { CHAT_PANEL_WIDTH, CHAT_WIDTH_MAX, CHAT_WIDTH_MIN } from '../../shared/types';
import { CHAT_WIDTH_STEP, ChatPanelRects, clampChatWidth } from '../layout/chat-panel';
import { useTranslation } from '../hooks/useTranslation';
import { IconButton, color, fontSize, zIndex } from './ui';

import type { ElectronAPI } from '../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** While dragging, the width (and so every view's bounds) changes at most this often. */
export const RESIZE_THROTTLE_MS = 32;

interface Props {
  rects: ChatPanelRects;
  channel: string;
  /** How to show the channel (its display name); `channel` (the login) stays for opening the chat. */
  label?: string;
  windowWidth: number;
}

/** Save a width and show it (reset button, keyboard, end of a drag). */
function commitWidth(width: number): void {
  uiStore.getState().setChatWidth(width);
  window.electronAPI.setChatPanelWidth(width);
}

/**
 * The UI-shell parts of the chat panel: the drag handle on its left edge and the header above the
 * native chat view. Both sit in strips the layout reserves for them (chatPanelRects), never over
 * the chat view (they would be hidden under it) nor over the streams.
 */
export default function ChatPanelChrome({ rects, channel, label, windowWidth }: Props) {
  const t = useTranslation();
  const width = rects.column.width;
  const drag = useRef<{ startX: number; startWidth: number; pending: number | null; timer: ReturnType<typeof setTimeout> | null; last: number } | null>(null);

  // A drag cut short by an unmount (chat hidden by a key) must not leave the UI shell over the chat.
  useEffect(() => () => {
    if (drag.current?.timer) clearTimeout(drag.current.timer);
    if (drag.current) uiStore.getState().setChatResizing(false);
  }, []);

  const flush = () => {
    const d = drag.current;
    if (!d) return;
    d.timer = null;
    if (d.pending === null) return;
    d.last = d.pending;
    d.pending = null;
    uiStore.getState().setChatWidth(d.last);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { startX: e.clientX, startWidth: width, pending: null, timer: null, last: width };
    // The UI shell goes over the chat view meanwhile, else moving onto the chat loses the pointer.
    uiStore.getState().setChatResizing(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    d.pending = clampChatWidth(d.startWidth + d.startX - e.clientX, windowWidth);
    if (d.timer === null) d.timer = setTimeout(flush, RESIZE_THROTTLE_MS);
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    if (d.timer) clearTimeout(d.timer);
    flush();
    drag.current = null;
    uiStore.getState().setChatResizing(false);
    if (d.last !== d.startWidth) window.electronAPI.setChatPanelWidth(d.last);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next: Record<string, number> = {
      ArrowLeft: width + CHAT_WIDTH_STEP,
      ArrowRight: width - CHAT_WIDTH_STEP,
      Home: CHAT_WIDTH_MIN,
      End: CHAT_WIDTH_MAX,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    e.stopPropagation();
    commitWidth(clampChatWidth(next[e.key], windowWidth));
  };

  const { handle, header } = rects;
  return (
    <>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('chat_resizeHandle')}
        title={t('chat_resizeHandle')}
        aria-valuenow={width}
        aria-valuemin={CHAT_WIDTH_MIN}
        aria-valuemax={clampChatWidth(CHAT_WIDTH_MAX, windowWidth)}
        tabIndex={0}
        className="ssg-chat-handle"
        data-testid="chat-resize-handle"
        style={{ position: 'absolute', left: handle.x, top: handle.y, width: handle.width, height: handle.height, zIndex: zIndex.topBar }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onDoubleClick={() => commitWidth(CHAT_PANEL_WIDTH)}
        onKeyDown={onKeyDown}
      />
      <div
        data-testid="chat-header"
        style={{
          position: 'absolute', left: header.x, top: header.y, width: header.width, height: header.height,
          zIndex: zIndex.topBar, display: 'flex', alignItems: 'center', gap: 2, padding: '0 6px 0 10px',
          background: 'rgba(10,10,18,0.92)', borderBottom: `1px solid ${color.divider}`, boxSizing: 'border-box',
        }}
      >
        <span style={{ flex: 1, minWidth: 0, color: color.textTertiary, fontSize: fontSize.md, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label ?? channel}
        </span>
        <IconButton
          label={t('chat_resetWidth')}
          icon={<RotateCcw size={15} />}
          disabled={width === clampChatWidth(CHAT_PANEL_WIDTH, windowWidth)}
          onClick={() => commitWidth(CHAT_PANEL_WIDTH)}
        />
        <IconButton
          label={t('chat_popOut')}
          icon={<SquareArrowOutUpRight size={15} />}
          onClick={() => {
            window.electronAPI.popOutChat(channel);
            // The panel steps aside while the chat has its own window; C brings it back.
            uiStore.getState().setChatOpen(false);
          }}
        />
        <IconButton
          label={t('chat_hide')}
          icon={<X size={16} />}
          onClick={() => uiStore.getState().setChatOpen(false)}
        />
      </div>
    </>
  );
}
