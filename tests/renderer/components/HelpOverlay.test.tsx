/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import HelpOverlay, { HELP_SIZE } from '../../../src/renderer/components/HelpOverlay';
import { modalBoxStyle } from '../../../src/renderer/components/ui';
import { uiStore } from '../../../src/renderer/store/ui-store';
import { audioStore } from '../../../src/renderer/store/audio-store';

// app-logo.png is imported by HelpOverlay — map it to a stub
jest.mock('../../../src/renderer/assets/app-logo.png', () => 'test-logo.png', { virtual: true });

beforeEach(() => {
  jest.clearAllMocks();
  uiStore.setState({ helpOpen: true, locale: 'en' });
  audioStore.setState({ mode: 'multi', mainSlot: 0, audioSlot: 0, unmutedSlots: new Set([0]), singleMuted: false });
});

describe('HelpOverlay', () => {
  it('renders with keyboard shortcuts table', () => {
    render(<HelpOverlay />);
    expect(screen.getByText('Controls')).toBeInTheDocument();
    expect(screen.getByText('Keyboard')).toBeInTheDocument();
    expect(screen.getByText('Mouse / trackpad')).toBeInTheDocument();
  });

  it('renders keyboard shortcut keys', () => {
    render(<HelpOverlay />);
    expect(screen.getByText('?')).toBeInTheDocument();
    expect(screen.getByText('Esc')).toBeInTheDocument();
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByText('M')).toBeInTheDocument();
    expect(screen.getByText('R')).toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
  });

  it('shows multi-mode mute description when mode=multi', () => {
    audioStore.setState({ mode: 'multi' });
    render(<HelpOverlay />);
    // help_muteMulti = 'Toggle mute', appears in mouse section
    const muteDescriptions = screen.getAllByText('Toggle mute');
    expect(muteDescriptions.length).toBeGreaterThan(0);
  });

  it('shows single-mode mute description when mode=single', () => {
    audioStore.setState({ mode: 'single' });
    render(<HelpOverlay />);
    // help_muteSingle = 'Set audio source', appears in mouse section
    const audioSourceDescs = screen.getAllByText('Set audio source');
    expect(audioSourceDescs.length).toBeGreaterThan(0);
  });

  it('shows single-mode M key description when mode=single', () => {
    audioStore.setState({ mode: 'single' });
    render(<HelpOverlay />);
    expect(screen.getByText('Set audio source (focused stream, else main)')).toBeInTheDocument();
  });

  it('shows multi-mode M key description when mode=multi', () => {
    audioStore.setState({ mode: 'multi' });
    render(<HelpOverlay />);
    expect(screen.getByText('Toggle mute (focused stream, else main)')).toBeInTheDocument();
  });

  it('close button calls setHelpOpen(false)', () => {
    render(<HelpOverlay />);
    const closeBtn = screen.getByRole('button');
    fireEvent.click(closeBtn);
    expect(uiStore.getState().helpOpen).toBe(false);
  });

  it('clicking backdrop calls setHelpOpen(false)', () => {
    const { container } = render(<HelpOverlay />);
    // The backdrop is the outermost div (the one with the onClick handler)
    const backdrop = container.firstChild as HTMLElement;
    fireEvent.click(backdrop);
    expect(uiStore.getState().helpOpen).toBe(false);
  });

  it('clicking modal content does NOT call setHelpOpen(false)', () => {
    const { container } = render(<HelpOverlay />);
    const backdrop = container.firstChild as HTMLElement;
    // The modal is the second child (inside backdrop)
    const modal = backdrop.firstChild as HTMLElement;
    fireEvent.click(modal);
    expect(uiStore.getState().helpOpen).toBe(true);
  });

  it('lists the tile-selection keys and the trackpad mute button', () => {
    render(<HelpOverlay />);
    expect(screen.getByText('1–9, 0')).toBeInTheDocument();
    expect(screen.getByText('Make stream 1–9 main (0 = stream 10)')).toBeInTheDocument();
    expect(screen.getByText('← ↑ → ↓')).toBeInTheDocument();
    expect(screen.getByText('Enter')).toBeInTheDocument();
    expect(screen.getByText('Speaker button on a stream (hover)')).toBeInTheDocument();
  });

  it('labels the close button and translates the new rows into Russian', () => {
    uiStore.setState({ locale: 'ru' });
    render(<HelpOverlay />);
    expect(screen.getByRole('button', { name: 'Закрыть' })).toHaveAttribute('title', 'Закрыть');
    expect(screen.getByText('Сделать главным стрим 1–9 (0 = стрим 10)')).toBeInTheDocument();
    expect(screen.getByText('Мышь / тачпад')).toBeInTheDocument();
  });

  it('renders mouse action rows', () => {
    render(<HelpOverlay />);
    expect(screen.getByText('Click a background stream')).toBeInTheDocument();
    expect(screen.getByText('Double-click the main stream')).toBeInTheDocument();
  });
});

describe('HelpOverlay layout', () => {
  it('scrolls the rows inside the modal instead of past it', () => {
    render(<HelpOverlay />);
    const scroll = screen.getByTestId('help-scroll');
    expect(scroll.style.overflowY).toBe('auto');
    expect(scroll.style.minHeight).toMatch(/^0(px)?$/);
    // The scroll area takes the space left in the modal; it no longer allows 100vh.
    expect(scroll.style.maxHeight).toBe('');
    expect(modalBoxStyle(HELP_SIZE)).toMatchObject({ maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' });
    expect(modalBoxStyle(HELP_SIZE).width).toBe('min(700px, calc(100vw - 32px))');
  });

  it('puts the mouse action chip before its description, like the keyboard column', () => {
    render(<HelpOverlay />);
    const chip = screen.getByText('Click a background stream');
    expect(chip.nextElementSibling).toHaveTextContent('Make it the main stream');
    expect(chip.previousElementSibling).toBeNull();
  });

  it('lists the empty-tile and lists rows', () => {
    render(<HelpOverlay />);
    expect(screen.getByText('Click empty tile')).toBeInTheDocument();
    expect(screen.getByText('Add a stream')).toBeInTheDocument();
    expect(screen.getByText('Settings → Lists')).toBeInTheDocument();
    expect(screen.getByText('Save and load sets of streams')).toBeInTheDocument();
  });

  it('names the secondary tile in the Russian middle-click row', () => {
    uiStore.setState({ locale: 'ru' });
    render(<HelpOverlay />);
    expect(screen.getByText('Средняя кнопка мыши на фоновом стриме')).toBeInTheDocument();
  });
});
