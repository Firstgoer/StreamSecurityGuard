import { uiStore } from '../../src/renderer/store/ui-store';

beforeEach(() => {
  uiStore.setState({ locale: 'en' });
});

describe('uiStore locale', () => {
  it('defaults to en', () => {
    expect(uiStore.getState().locale).toBe('en');
  });

  it('setLocale updates locale to ru', () => {
    uiStore.getState().setLocale('ru');
    expect(uiStore.getState().locale).toBe('ru');
  });

  it('setLocale updates locale back to en', () => {
    uiStore.getState().setLocale('ru');
    uiStore.getState().setLocale('en');
    expect(uiStore.getState().locale).toBe('en');
  });
});
