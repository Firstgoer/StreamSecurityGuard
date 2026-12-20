/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import UpdateCheck, { updateStatus, coversAppUpdate } from '../../../src/renderer/components/UpdateCheck';
import InstallingUpdateCard from '../../../src/renderer/components/InstallingUpdateCard';
import { uiStore } from '../../../src/renderer/store/ui-store';
import type { UpdateCheckResult } from '../../../src/shared/types';

const base = { manualUpdateCheck: null, updateInfo: null, updateReady: false, updateProgress: null, updateFailed: false };
const done = (result: UpdateCheckResult) => ({ status: 'done' as const, result });
const app = (version: string) => ({ app: { latestVersion: version, releaseUrl: 'u' } });

describe('updateStatus', () => {
  it('shows nothing before a manual check when no update is known', () => {
    expect(updateStatus(base)).toBeNull();
  });

  it('checking wins over everything', () => {
    expect(updateStatus({ ...base, updateReady: true, manualUpdateCheck: { status: 'checking' } })).toEqual({ kind: 'checking' });
  });

  it('a downloaded or downloading update shows without a manual check', () => {
    expect(updateStatus({ ...base, updateReady: true, updateInfo: app('1.3.0') })).toEqual({ kind: 'ready', version: '1.3.0' });
    expect(updateStatus({ ...base, updateProgress: 20, updateInfo: app('1.3.0') })).toEqual({ kind: 'downloading', version: '1.3.0', percent: 20 });
  });

  it('ready takes the version from the check when no push carried it', () => {
    expect(updateStatus({ ...base, updateReady: true, manualUpdateCheck: done({ app: { state: 'ready', version: '1.3.0' }, streamlink: 'upToDate' }) }))
      .toEqual({ kind: 'ready', version: '1.3.0' });
    expect(updateStatus({ ...base, updateReady: true })).toEqual({ kind: 'ready', version: '' });
    expect(updateStatus({ ...base, manualUpdateCheck: done({ app: { state: 'ready', version: '1.3.0' }, streamlink: 'upToDate' }) }))
      .toEqual({ kind: 'ready', version: '1.3.0' });
  });

  it('a download that failed after the check shows as failed', () => {
    const check = done({ app: { state: 'downloading', version: '1.3.0', percent: 10 }, streamlink: 'upToDate' });
    expect(updateStatus({ ...base, manualUpdateCheck: check })).toEqual({ kind: 'downloading', version: '1.3.0', percent: 10 });
    expect(updateStatus({ ...base, manualUpdateCheck: check, updateFailed: true })).toEqual({ kind: 'failed' });
  });

  it('a failed streamlink check fails the whole check; updating streamlink counts as found', () => {
    expect(updateStatus({ ...base, manualUpdateCheck: done({ app: { state: 'upToDate' }, streamlink: 'failed' }) })).toEqual({ kind: 'failed' });
    expect(updateStatus({ ...base, manualUpdateCheck: done({ app: { state: 'upToDate' }, streamlink: 'updating' }) })).toEqual({ kind: 'streamlink' });
    expect(updateStatus({ ...base, manualUpdateCheck: done({ app: { state: 'upToDate' }, streamlink: 'unknown' }) })).toEqual({ kind: 'upToDate' });
  });

  it('coversAppUpdate: only states that already name the app update', () => {
    expect(coversAppUpdate(null)).toBe(false);
    expect(coversAppUpdate({ kind: 'upToDate' })).toBe(false);
    expect(coversAppUpdate({ kind: 'ready', version: '1' })).toBe(true);
    expect(coversAppUpdate({ kind: 'downloading', version: '1', percent: 0 })).toBe(true);
    expect(coversAppUpdate({ kind: 'available', version: '1', releaseUrl: 'u' })).toBe(true);
  });
});

describe('InstallingUpdateCard', () => {
  beforeEach(() => { uiStore.setState({ locale: 'en' }); });

  it('says what is happening, with the version', () => {
    render(<InstallingUpdateCard version="1.3.0" />);
    expect(screen.getByRole('status')).toHaveTextContent('Installing update v1.3.0…');
    expect(screen.getByText('StreamSecurityGuard will close and reopen in a moment.')).toBeInTheDocument();
  });

  it('without a version', () => {
    render(<InstallingUpdateCard version="" />);
    expect(screen.getByText('Installing update…')).toBeInTheDocument();
  });

  it('in Russian', () => {
    uiStore.setState({ locale: 'ru' });
    render(<InstallingUpdateCard version="1.3.0" />);
    expect(screen.getByText('Установка обновления v1.3.0…')).toBeInTheDocument();
    expect(screen.getByText('StreamSecurityGuard закроется и сразу откроется снова.')).toBeInTheDocument();
  });
});

describe('UpdateCheck layout', () => {
  beforeEach(() => uiStore.setState({ locale: 'en' }));

  it('puts the result above the button, so "Check for updates" is the last thing in Settings', () => {
    render(<UpdateCheck status={{ kind: 'upToDate' }} />);
    const status = screen.getByRole('status');
    const button = screen.getByRole('button', { name: 'Check for updates' });
    expect(status.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status.textContent).toBe("You're up to date");
  });

  it('scrolls the result into view whenever it changes, not before the first one', () => {
    const scroll = jest.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      const { rerender } = render(<UpdateCheck status={null} />);
      expect(scroll).not.toHaveBeenCalled();
      rerender(<UpdateCheck status={{ kind: 'checking' }} />);
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' });
      rerender(<UpdateCheck status={{ kind: 'downloading', version: '1.2.5', percent: 10 }} />);
      rerender(<UpdateCheck status={{ kind: 'downloading', version: '1.2.5', percent: 40 }} />);
      // Progress ticks within the same state don't scroll again.
      expect(scroll).toHaveBeenCalledTimes(2);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });
});
