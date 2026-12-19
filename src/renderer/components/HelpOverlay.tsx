import React from 'react';
import { X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { useTranslation } from '../hooks/useTranslation';
import appLogo from '../assets/app-logo.png';

export default function HelpOverlay() {
  const { setHelpOpen } = uiStore();
  const { mode } = audioStore();
  const t = useTranslation();

  const muteDesc = mode === 'multi' ? t('help_muteMulti') : t('help_muteSingle');
  const mKeyDesc = mode === 'multi' ? t('help_keyMMulti') : t('help_keyMSingle');

  const KEYBOARD: [string, string][] = [
    ['?', t('help_keyQuestion')],
    ['Esc', t('help_keyEsc')],
    ['E', t('help_keyE')],
    ['C', t('help_keyC')],
    ['1–9, 0', t('help_keyDigits')],
    ['← ↑ → ↓', t('help_keyArrows')],
    ['Enter', t('help_keyEnter')],
    ['M', mKeyDesc],
    ['R', t('help_keyRTile')],
    ['P', t('help_keyP')],
    ['Q', t('help_keyQ')],
    ['+ / −', t('help_keyVolume')],
    ['A', t('help_keyA')],
    ['Z', t('help_keyZ')],
    ['D', t('help_keyD')],
  ];

  const MOUSE: [string, string][] = [
    [t('help_mouseClickSecondary'), t('help_mouseClickSecondaryDesc')],
    [t('help_mouseDblMain'), t('help_mouseDblMainDesc')],
    [t('help_mouseRightHold'), t('help_mouseRightHoldDesc')],
    [t('help_mouseMidClick'), muteDesc],
    [t('help_mouseMuteButton'), muteDesc],
    [t('help_mouseRightMain'), muteDesc],
    [t('help_mouseHoverMain'), t('help_mouseHoverMainDesc')],
    [t('help_mouseHoverSecondary'), t('help_mouseHoverSecondaryDesc')],
    [t('help_mouseClickEmpty'), t('help_mouseClickEmptyDesc')],
    [t('help_lists'), t('help_listsDesc')],
  ];

  return (
    <div style={styles.backdrop} onClick={() => setHelpOpen(false)}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <img src={appLogo} style={styles.modalBg} alt="" />
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>{t('help_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={() => setHelpOpen(false)}><X size={16} /></button>
        </div>
        <div style={styles.content} data-testid="help-scroll">
        <div style={styles.cols}>
          <div style={styles.col}>
            <div style={styles.colHeader}>{t('help_colKeyboard')}</div>
            {KEYBOARD.map(([key, desc]) => (
              <div key={key} style={styles.row}>
                <kbd style={styles.kbd}>{key}</kbd>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
          <div style={styles.col}>
            <div style={styles.colHeader}>{t('help_colMouse')}</div>
            {MOUSE.map(([action, desc]) => (
              <div key={action} style={styles.row}>
                <span style={styles.action}>{action}</span>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

export const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  // Fits small windows: the modal never exceeds the window, and the rows scroll inside it.
  modal: { position: 'relative', background: '#111827', borderRadius: 10, width: 'min(700px, calc(100vw - 32px))', maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  modalBg: { position: 'absolute', width: 'auto', height: '100%', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0.1, pointerEvents: 'none', userSelect: 'none', zIndex: 0 },
  header: { position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', padding: '28px 28px 20px' },
  content: { position: 'relative', zIndex: 1, padding: '0 28px 28px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  cols: { display: 'flex', flexWrap: 'wrap', gap: 32 },
  col: { flex: '1 1 280px', minWidth: 0 },
  colHeader: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  kbd: { background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, fontFamily: 'monospace', minWidth: 60, textAlign: 'center' as const, flexShrink: 0 },
  action: { background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, width: 150, flexShrink: 0 },
  desc: { color: '#9ca3af', fontSize: 13 },
};
