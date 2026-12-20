import React from 'react';
import { uiStore } from '../store/ui-store';
import { audioStore } from '../store/audio-store';
import { useTranslation } from '../hooks/useTranslation';
import appLogo from '../assets/app-logo.png';
import { Modal, ModalBody, SectionTitle, color, fontMono, fontSize, radius, zIndex } from './ui';

/** Fits small windows: never wider than the window, and the rows scroll inside it. */
export const HELP_SIZE = { width: 700, maxHeight: '80vh' };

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
    ['S', t('help_keyS')],
    ['D', t('help_keyD')],
  ];

  const MOUSE: [string, string][] = [
    [t('help_mouseClickSecondary'), t('help_mouseClickSecondaryDesc')],
    [t('help_mouseDblMain'), t('help_mouseDblMainDesc')],
    [t('help_mouseRightHold'), t('help_mouseRightHoldDesc')],
    [t('help_mouseMidClick'), muteDesc],
    [t('help_mouseDrag'), t('help_mouseDragDesc')],
    [t('help_mouseMuteButton'), muteDesc],
    [t('help_mouseRightMain'), muteDesc],
    [t('help_mouseHoverMain'), t('help_mouseHoverMainDesc')],
    [t('help_mouseHoverSecondary'), t('help_mouseHoverSecondaryDesc')],
    [t('help_mouseClickEmpty'), t('help_mouseClickEmptyDesc')],
    [t('help_lists'), t('help_listsDesc')],
  ];

  return (
    <Modal
      title={t('help_title')}
      onClose={() => setHelpOpen(false)}
      zIndex={zIndex.help}
      {...HELP_SIZE}
      decoration={<img src={appLogo} style={styles.modalBg} alt="" />}
    >
      <ModalBody data-testid="help-scroll">
        <div style={styles.cols}>
          <div style={styles.col}>
            <SectionTitle style={styles.colHeader}>{t('help_colKeyboard')}</SectionTitle>
            {KEYBOARD.map(([key, desc]) => (
              <div key={key} style={styles.row}>
                <kbd style={styles.kbd}>{key}</kbd>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
          <div style={styles.col}>
            <SectionTitle style={styles.colHeader}>{t('help_colMouse')}</SectionTitle>
            {MOUSE.map(([action, desc]) => (
              <div key={action} style={styles.row}>
                <span style={styles.action}>{action}</span>
                <span style={styles.desc}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </ModalBody>
    </Modal>
  );
}

const chip: React.CSSProperties = {
  background: color.surface, border: `1px solid ${color.border}`, borderRadius: radius.sm,
  color: '#e5e7eb', padding: '2px 6px', fontSize: fontSize.sm, flexShrink: 0,
};

const styles: Record<string, React.CSSProperties> = {
  modalBg: { position: 'absolute', width: 'auto', height: '100%', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0.1, pointerEvents: 'none', userSelect: 'none', zIndex: 0 },
  cols: { display: 'flex', flexWrap: 'wrap', gap: 32 },
  col: { flex: '1 1 280px', minWidth: 0 },
  colHeader: { marginBottom: 12 },
  row: { display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  kbd: { ...chip, fontFamily: fontMono, minWidth: 60, textAlign: 'center' },
  action: { ...chip, width: 150 },
  desc: { color: color.textTertiary, fontSize: fontSize.md },
};
