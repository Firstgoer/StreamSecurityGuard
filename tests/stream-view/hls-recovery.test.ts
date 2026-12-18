import { HlsRecoveryPolicy, MAX_RECOVERY_ATTEMPTS } from '../../src/stream-view/hls-recovery';

describe('HlsRecoveryPolicy', () => {
  test('media errors try recoverMediaError a limited number of times', () => {
    const p = new HlsRecoveryPolicy();
    for (let i = 0; i < MAX_RECOVERY_ATTEMPTS; i++) expect(p.onFatal('mediaError')).toBe('recover-media');
    expect(p.onFatal('mediaError')).toBe('give-up');
  });

  test('network errors try startLoad a limited number of times', () => {
    const p = new HlsRecoveryPolicy(2);
    expect(p.onFatal('networkError')).toBe('restart-load');
    expect(p.onFatal('networkError')).toBe('restart-load');
    expect(p.onFatal('networkError')).toBe('give-up');
  });

  test('media and network attempts are counted separately', () => {
    const p = new HlsRecoveryPolicy(1);
    expect(p.onFatal('networkError')).toBe('restart-load');
    expect(p.onFatal('mediaError')).toBe('recover-media');
    expect(p.onFatal('networkError')).toBe('give-up');
  });

  test('other fatal errors give up at once', () => {
    expect(new HlsRecoveryPolicy().onFatal('muxError')).toBe('give-up');
  });

  test('reset() after media buffers again restores the attempts', () => {
    const p = new HlsRecoveryPolicy(1);
    p.onFatal('mediaError');
    p.onFatal('networkError');
    p.reset();
    expect(p.onFatal('mediaError')).toBe('recover-media');
    expect(p.onFatal('networkError')).toBe('restart-load');
  });
});
