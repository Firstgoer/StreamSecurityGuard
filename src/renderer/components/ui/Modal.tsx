import React, { useId } from 'react';
import { X } from 'lucide-react';
import IconButton from './IconButton';
import { color, fontSize, radius, space } from './tokens';
import { useTranslation } from '../../hooks/useTranslation';

/** Inner padding of a dialog: header, body and footer line up on it. */
export const MODAL_PADDING = space.xxl;

export interface ModalSize {
  /** Width in px; never more than the window minus 16 px on each side. */
  width: number;
  /** CSS max-height; the body scrolls inside it. */
  maxHeight?: string;
}

/** The dialog box's sizing (exported so tests can check it: jsdom drops `min()` from inline styles). */
export function modalBoxStyle({ width, maxHeight = '80vh' }: ModalSize): React.CSSProperties {
  return {
    position: 'relative',
    background: color.bg, border: `1px solid ${color.divider}`, borderRadius: radius.lg,
    boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
    width: `min(${width}px, calc(100vw - 32px))`, maxHeight,
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
  };
}

type Props = ModalSize & {
  title: React.ReactNode;
  /** Close button and (unless `closeOnBackdrop` is false) backdrop click. */
  onClose: () => void;
  /** Stacking layer, from `zIndex` in tokens. */
  zIndex: number;
  /** Clicking outside the box closes it. Default true. */
  closeOnBackdrop?: boolean;
  /**
   * Esc is normally handled by App's window keydown handler, which knows which layer is on top
   * (Add streams over edit mode, Help over everything). Pass this only for a dialog App does not
   * know about: Esc inside the dialog then calls it and goes no further.
   */
  onEscape?: () => void;
  /** Drawn behind the content (e.g. Help's faded logo). */
  decoration?: React.ReactNode;
  /** Laid out in a column under the header; use `ModalBody` for a padded scrolling area. */
  children: React.ReactNode;
};

/**
 * A centred dialog: backdrop, box with a title and a close button, then the children.
 * role="dialog" + aria-modal, labelled by its title.
 */
export default function Modal({ title, onClose, zIndex, width, maxHeight, closeOnBackdrop = true, onEscape, decoration, children }: Props) {
  const t = useTranslation();
  const titleId = useId();
  return (
    <div
      style={{ ...styles.backdrop, zIndex }}
      onClick={closeOnBackdrop ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={modalBoxStyle({ width, maxHeight })}
        onClick={e => e.stopPropagation()}
        onKeyDown={onEscape && (e => { if (e.key === 'Escape') { e.stopPropagation(); onEscape(); } })}
      >
        {decoration}
        <div style={styles.header}>
          <span id={titleId} style={styles.title}>{title}</span>
          <IconButton label={t('a11y_close')} icon={<X size={16} />} onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}

/** The padded body of a dialog; it takes the space left and scrolls inside the box. */
export function ModalBody({ style, ...rest }: React.ComponentProps<'div'>) {
  return <div style={{ ...modalBodyStyle, ...style }} {...rest} />;
}

export const modalBodyStyle: React.CSSProperties = {
  position: 'relative', flex: '1 1 auto', minHeight: 0, overflowY: 'auto',
  padding: MODAL_PADDING, display: 'flex', flexDirection: 'column', gap: space.lg,
};

const styles: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, background: color.backdrop, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  header: {
    position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    gap: space.md, padding: `${MODAL_PADDING - 2}px ${MODAL_PADDING - 4}px 0 ${MODAL_PADDING}px`,
  },
  title: { color: color.textPrimary, fontWeight: 600, fontSize: fontSize.lg },
};
