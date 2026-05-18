import { uiStore } from '../../src/renderer/store/ui-store';

beforeEach(() => {
  uiStore.setState({ locale: 'en' });
});

describe('uiStore hardwareAcceleration', () => {
  beforeEach(() => {
    uiStore.setState({ hardwareAcceleration: true, appliedHardwareAcceleration: true });
  });

  it('defaults to true', () => {
    expect(uiStore.getState().hardwareAcceleration).toBe(true);
  });

  it('setHardwareAcceleration updates the value', () => {
    uiStore.getState().setHardwareAcceleration(false);
    expect(uiStore.getState().hardwareAcceleration).toBe(false);
  });

  it('setAppliedHardwareAcceleration updates the applied value', () => {
    uiStore.getState().setAppliedHardwareAcceleration(false);
    expect(uiStore.getState().appliedHardwareAcceleration).toBe(false);
  });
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
