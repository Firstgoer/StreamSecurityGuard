import React from 'react';
import { RotateCw } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { color, fontSize, radius, zIndex } from './ui';

/**
 * Shown after "Restart to update" until the app quits (a moment later) for the installer: says
 * what is happening, so the window closing is not a surprise. Over everything, blocks clicks.
 * `version` may be '' when the UI does not know it.
 */
export default function InstallingUpdateCard({ version }: { version: string }) {
  const t = useTranslation();
  const title = version
    ? t('update_installingTitle').replace('{version}', version)
    : t('update_installingTitleNoVersion');
  return (
    <div style={styles.backdrop} data-testid="installing-update">
      <div role="status" aria-live="assertive" style={styles.card}>
        <RotateCw size={20} color={color.accentText} style={styles.icon} aria-hidden="true" />
        <div style={styles.title}>{title}</div>
        <div style={styles.body}>{t('update_installingBody')}</div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: 'fixed', inset: 0, zIndex: zIndex.installingUpdate, background: color.backdrop,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  card: {
    background: color.bg, border: `1px solid ${color.divider}`, borderRadius: radius.lg,
    boxShadow: '0 20px 60px rgba(0,0,0,0.5)', padding: '20px 24px',
    width: 'min(360px, calc(100vw - 32px))', textAlign: 'center',
  },
  icon: { marginBottom: 10 },
  title: { color: color.textPrimary, fontSize: fontSize.lg, fontWeight: 600, marginBottom: 6 },
  body: { color: color.textTertiary, fontSize: fontSize.md, lineHeight: 1.5 },
};
