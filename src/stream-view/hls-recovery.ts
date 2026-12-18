/**
 * Decides how the player answers a fatal hls.js error: try hls.js's own recovery a few times
 * (`recoverMediaError()` for media errors, `startLoad()` for network errors) before giving up
 * and reporting the tile dead, so main's background retry (src/main/stream-recovery.ts) takes over.
 * Kept free of hls.js and the DOM so it is unit-testable.
 */

export const MAX_RECOVERY_ATTEMPTS = 3;

export type RecoveryAction = 'recover-media' | 'restart-load' | 'give-up';

export class HlsRecoveryPolicy {
  private media = 0;
  private network = 0;

  constructor(private readonly maxAttempts = MAX_RECOVERY_ATTEMPTS) {}

  /** `type` is hls.js's ErrorTypes value ('mediaError', 'networkError', …) of a fatal error. */
  onFatal(type: string): RecoveryAction {
    if (type === 'mediaError' && this.media < this.maxAttempts) {
      this.media++;
      return 'recover-media';
    }
    if (type === 'networkError' && this.network < this.maxAttempts) {
      this.network++;
      return 'restart-load';
    }
    return 'give-up';
  }

  /** Media got buffered again: the recovery worked, so later errors get fresh attempts. */
  reset(): void {
    this.media = 0;
    this.network = 0;
  }
}
