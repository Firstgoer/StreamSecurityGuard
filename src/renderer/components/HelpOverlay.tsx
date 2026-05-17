import React from 'react';
import { X } from 'lucide-react';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { useTranslation } from '../hooks/useTranslation';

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
    ['M', mKeyDesc],
    ['R', t('help_keyR')],
    ['D', t('help_keyD')],
  ];

  const MOUSE: [string, string][] = [
    [t('help_mouseClickSecondary'), t('help_mouseClickSecondaryDesc')],
    [t('help_mouseDblMain'), t('help_mouseDblMainDesc')],
    [t('help_mouseRightHold'), t('help_mouseRightHoldDesc')],
    [t('help_mouseMidClick'), muteDesc],
    [t('help_mouseRightMain'), muteDesc],
    [t('help_mouseHoverMain'), t('help_mouseHoverMainDesc')],
    [t('help_mouseHoverSecondary'), t('help_mouseHoverSecondaryDesc')],
  ];

  return (
    <div style={styles.backdrop} onClick={() => setHelpOpen(false)}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={{ color: '#f9fafb', fontWeight: 600 }}>{t('help_title')}</span>
          <button style={styles.closeBtn} onClick={() => setHelpOpen(false)}><X size={16} /></button>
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
          <div>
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
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  modal: { background: '#111827', borderRadius: 10, padding: 28, width: 700, maxHeight: '80vh', overflowY: 'auto' },
  header: { display: 'flex', justifyContent: 'space-between', marginBottom: 20 },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', display: 'flex', alignItems: 'center' },
  cols: { display: 'flex', gap: 32 },
  colHeader: { color: '#6b7280', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  kbd: { background: '#1f2937', border: '1px solid #374151', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, fontFamily: 'monospace', minWidth: 60, textAlign: 'center' as const },
  action: { background: '#1f2937', borderRadius: 4, color: '#e5e7eb', padding: '2px 6px', fontSize: 12, minWidth: 160 },
  desc: { color: '#9ca3af', fontSize: 13 },
};
