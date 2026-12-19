/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal, ModalBody, modalBoxStyle } from '../../../../src/renderer/components/ui';
import { uiStore } from '../../../../src/renderer/store/ui-store';

beforeEach(() => uiStore.setState({ locale: 'en' }));

function open(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
  const onClose = jest.fn();
  const utils = render(
    <Modal title="Things" onClose={onClose} zIndex={450} width={500} {...props}>
      <ModalBody data-testid="body"><button>Inside</button></ModalBody>
    </Modal>,
  );
  return { onClose, ...utils };
}

describe('Modal', () => {
  it('is a modal dialog named by its title, with a Close button', () => {
    const { onClose } = open();
    const dialog = screen.getByRole('dialog', { name: 'Things' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveAttribute('title', 'Close');
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a backdrop click, not on a click inside', () => {
    const { onClose } = open();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Inside' }));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.parentElement!.style.zIndex).toBe('450');
    fireEvent.click(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('can ignore backdrop clicks', () => {
    const { onClose } = open({ closeOnBackdrop: false });
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves Esc to App unless onEscape is given', () => {
    const outer = jest.fn();
    window.addEventListener('keydown', outer);
    const { onClose, unmount } = open();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Inside' }), { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    unmount();

    const onEscape = jest.fn();
    open({ onEscape });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Inside' }), { key: 'a' });
    expect(onEscape).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Inside' }), { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
    // It went no further than the dialog.
    expect(outer).toHaveBeenCalledTimes(2);
    window.removeEventListener('keydown', outer);
  });

  it('draws a decoration and a scrolling body', () => {
    open({ decoration: <img alt="" data-testid="deco" /> });
    expect(screen.getByTestId('deco')).toBeInTheDocument();
    const body = screen.getByTestId('body');
    expect(body.style.overflowY).toBe('auto');
    expect(body.style.minHeight).toMatch(/^0(px)?$/);
  });

  it('is centred, never wider than the window, with a max height', () => {
    // jsdom drops min() from inline styles, so check the style object.
    expect(modalBoxStyle({ width: 500 })).toMatchObject({
      width: 'min(500px, calc(100vw - 32px))', maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column',
    });
    expect(modalBoxStyle({ width: 300, maxHeight: '50vh' }).maxHeight).toBe('50vh');
  });

  it('translates the Close label', () => {
    uiStore.setState({ locale: 'ru' });
    open();
    expect(screen.getByRole('button', { name: 'Закрыть' })).toBeInTheDocument();
  });
});
