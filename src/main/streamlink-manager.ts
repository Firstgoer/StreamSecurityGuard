import { execFile, ChildProcess } from 'child_process';
import { Quality } from '../shared/types';

export class StreamlinkManager {
  private processes = new Map<number, ChildProcess>();
  private token = '';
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

  setToken(token: string): void { this.token = token; }

  async getHlsUrl(channel: string, quality: Quality, lowLatency = false): Promise<string> {
    await this.binaryReady;
    const args: string[] = [];
    if (lowLatency) args.push('--twitch-low-latency');
    // Append ',best' so if the exact quality isn't found streamlink falls back gracefully
    const qualityArg = (quality === 'best' || quality === 'worst') ? quality : `${quality},best`;
    args.push('--stream-url', `twitch.tv/${channel}`, qualityArg);
    return this.runStreamlink(args);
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

  private runStreamlink(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      console.log('[streamlink]', args.join(' '));
      execFile(this.binary, args, { timeout: 15000, env: this.env }, (err, stdout, stderr) => {
        if (stderr) console.warn('[streamlink] stderr:', stderr.trim());
        if (err) {
          if ((err as { code?: unknown }).code === 1) {
            if (stderr?.toLowerCase().includes('unauthorized')) {
              return reject(new Error('UNAUTHORIZED'));
            }
            if (stderr && /nameresolutionerror|failed to resolve|getaddrinfo|max retries exceeded|unable to open url|nodename nor servname/i.test(stderr)) {
              return reject(new Error('NETWORK_ERROR'));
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
    });
  }

  killSlot(slotIndex: number): void {
    const proc = this.processes.get(slotIndex);
    if (proc) { proc.kill(); this.processes.delete(slotIndex); }
  }

  async killAll(): Promise<void> {
    for (const [idx] of this.processes) this.killSlot(idx);
  }
}
