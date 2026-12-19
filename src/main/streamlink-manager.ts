import { execFile, ChildProcess } from 'child_process';
import { Quality } from '../shared/types';

export class StreamlinkManager {
  // The streamlink process resolving each slot's URL. A new start, killSlot or killAll ends it;
  // its late result is then dropped (rejects with CANCELLED) so it cannot overwrite a newer start.
  private processes = new Map<number, ChildProcess>();
  // Bumped by every start and kill of a slot, so a start still waiting for the binary (Windows)
  // knows it was superseded before it spawns anything.
  private slotGeneration = new Map<number, number>();
  private binary = 'streamlink';

  // On Windows, streams must wait for StreamlinkResolver to provide the binary path
  // (either system PATH or downloaded portable .exe). On other platforms resolves immediately.
  private readonly binaryReady: Promise<void>;
  private markReady!: () => void;

  constructor() {
    if (process.platform !== 'win32') {
      this.binaryReady = Promise.resolve();
    } else {
      this.binaryReady = new Promise(r => { this.markReady = r; });
    }
  }

  private readonly env = (() => {
    const isWin = process.platform === 'win32';
    const sep = isWin ? ';' : ':';
    const extraPaths = isWin
      ? [
          `${process.env.LOCALAPPDATA}\\Programs\\Python\\Python313\\Scripts`,
          `${process.env.LOCALAPPDATA}\\Programs\\Python\\Python312\\Scripts`,
          `${process.env.LOCALAPPDATA}\\Programs\\Python\\Python311\\Scripts`,
          `${process.env.LOCALAPPDATA}\\Programs\\Python\\Python310\\Scripts`,
          `${process.env.APPDATA}\\Python\\Scripts`,
          `${process.env.USERPROFILE}\\.local\\bin`,
        ]
      : ['/opt/homebrew/bin', '/usr/local/bin'];
    return {
      ...process.env,
      PATH: [process.env.PATH, ...extraPaths].filter(Boolean).join(sep),
    };
  })();

  setBinaryPath(p: string): void {
    this.binary = p;
    this.markReady?.();
  }

  /**
   * Resolve the HLS URL for `channel`. With a `slotIndex`, the slot's previous streamlink run is
   * killed first and this run can be ended with killSlot; a superseded run rejects with CANCELLED.
   * Streamlink never gets our Twitch token (it only works for Helix, see AGENTS.md).
   */
  async getHlsUrl(channel: string, quality: Quality, lowLatency = false, slotIndex?: number): Promise<string> {
    const gen = slotIndex === undefined ? 0 : this.bumpSlot(slotIndex);
    await this.binaryReady;
    if (slotIndex !== undefined && this.slotGeneration.get(slotIndex) !== gen) throw cancelled();
    const args: string[] = [];
    // Only affects streamlink's own HLS client, which --stream-url does not use: the player's
    // hls.js config does the real work (stream-view/hls-config.ts). Kept as it costs nothing.
    if (lowLatency) args.push('--twitch-low-latency');
    // Append ',best' so if the exact quality isn't found streamlink falls back gracefully
    const qualityArg = (quality === 'best' || quality === 'worst') ? quality : `${quality},best`;
    args.push('--stream-url', `twitch.tv/${channel}`, qualityArg);
    return this.runStreamlink(args, slotIndex);
  }

  async listQualities(channel: string): Promise<string[]> {
    await this.binaryReady;
    const args = ['--json', `twitch.tv/${channel}`];
    return new Promise((resolve) => {
      execFile(this.binary, args, { timeout: 12000, env: this.env }, (err, stdout) => {
        if (err) { resolve([]); return; }
        try {
          const data = JSON.parse(stdout);
          const keys: string[] = Object.keys(data.streams ?? {})
            .map((k: string) => k.replace(/\s*\([^)]*\)/g, '').trim())
            .filter((k: string, i: number, arr: string[]) => arr.indexOf(k) === i);
          resolve(keys);
        } catch { resolve([]); }
      });
    });
  }

  /** Kill the slot's running process (if any) and start a new generation. */
  private bumpSlot(slotIndex: number): number {
    this.killSlot(slotIndex);
    return this.slotGeneration.get(slotIndex) as number;
  }

  private runStreamlink(args: string[], slotIndex?: number): Promise<string> {
    return new Promise((resolve, reject) => {
      console.log('[streamlink]', args.join(' '));
      const child: ChildProcess = execFile(this.binary, args, { timeout: 15000, env: this.env }, (err, stdout, stderr) => {
        if (slotIndex !== undefined) {
          // Killed or replaced by a newer start: drop the result.
          if (this.processes.get(slotIndex) !== child) return reject(cancelled());
          this.processes.delete(slotIndex);
        }
        if (stderr) console.warn('[streamlink] stderr:', stderr.trim());
        if (err) {
          if ((err as { code?: unknown }).code === 1) {
            // Twitch refused the request. Our own token is never passed to streamlink, so there
            // is nothing to refresh: it is a plain error for this slot.
            if (stderr?.toLowerCase().includes('unauthorized')) {
              return reject(new Error('UNAUTHORIZED'));
            }
            if (stderr && /nameresolutionerror|failed to resolve|getaddrinfo|max retries exceeded|unable to open url|nodename nor servname/i.test(stderr)) {
              return reject(new Error('NETWORK_ERROR'));
            }
            // Not a Twitch channel URL streamlink understands (a name with characters Twitch never uses).
            if (stderr && /no plugin can handle url/i.test(stderr)) {
              return reject(new Error('NOT_FOUND'));
            }
            return reject(new Error('STREAM_OFFLINE'));
          }
          console.error('[streamlink] failed:', err.message);
          return reject(err);
        }
        const url = stdout.trim();
        if (!url.startsWith('http')) return reject(new Error(`Bad output: ${url || stderr}`));
        console.log('[streamlink] ok:', url.slice(0, 60) + '…');
        resolve(url);
      });
      if (slotIndex !== undefined) this.processes.set(slotIndex, child);
    });
  }

  /** End the slot's streamlink run, if any. Its result is ignored (the start rejects with CANCELLED). */
  killSlot(slotIndex: number): void {
    this.slotGeneration.set(slotIndex, (this.slotGeneration.get(slotIndex) ?? 0) + 1);
    const proc = this.processes.get(slotIndex);
    if (proc) { this.processes.delete(slotIndex); proc.kill(); }
  }

  async killAll(): Promise<void> {
    for (const idx of [...this.processes.keys()]) this.killSlot(idx);
  }
}

function cancelled(): Error {
  return new Error('CANCELLED');
}
