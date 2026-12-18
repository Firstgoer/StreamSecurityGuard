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
    ['R', t('help_keyR')],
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
  ];

  return (
    <div style={styles.backdrop} onClick={() => setHelpOpen(false)}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <img src={appLogo} style={styles.modalBg} alt="" />
        <div style={styles.content}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>{t('help_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={() => setHelpOpen(false)}><X size={16} /></button>
        </div>
        <div style={styles.cols}>
          <div>
            <div style={styles.colHeader}>{t('help_colKeyboard')}</div>
            {KEYBOARD.map(([key, desc]) => (
              <div key={key} style={styles.row}>
                <kbd style={styles.kbd}>{key}</kbd>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
          <div style={{ flex: 1 }}>
            <div style={styles.colHeaderRight}>{t('help_colMouse')}</div>
            {MOUSE.map(([action, desc]) => (
              <div key={action} style={styles.rowRight}>
                <span style={styles.descRight}>{desc}</span>
                <span style={styles.action}>{action}</span>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modal: { position: 'relative', background: '#111827', borderRadius: 10, width: 700, maxHeight: '80vh', overflow: 'hidden' },
  modalBg: { position: 'absolute', width: 'auto', height: '100%', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0.1, pointerEvents: 'none', userSelect: 'none', zIndex: 0 },
  content: { position: 'relative', zIndex: 1, padding: 28, maxHeight: '100vh', overflowY: 'auto' },
  header: { display: 'flex', justifyContent: 'space-between', marginBottom: 20 },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  cols: { display: 'flex', gap: 32 },
  colHeader: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  colHeaderRight: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12, textAlign: 'right' },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  rowRight: { display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end', gap: 10, marginBottom: 8 },
  kbd: { background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, fontFamily: 'monospace', minWidth: 60, textAlign: 'center' as const },
  action: { background: '#1f2937', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, minWidth: 160 },
  desc: { color: '#9ca3af', fontSize: 13 },
  descRight: { color: '#9ca3af', fontSize: 13, textAlign: 'right' },
};
