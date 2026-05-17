import { execFile, ChildProcess } from 'child_process';
import { Quality } from '../shared/types';

export class StreamlinkManager {
  private processes = new Map<number, ChildProcess>();
  private token = '';
  private binary = 'streamlink';
  private readonly env = {
    ...process.env,
    PATH: [process.env.PATH, '/opt/homebrew/bin', '/usr/local/bin'].filter(Boolean).join(':'),
  };

  setBinaryPath(p: string): void { this.binary = p; }
  setToken(token: string): void { this.token = token; }

  async getHlsUrl(channel: string, quality: Quality, lowLatency = false): Promise<string> {
    const args: string[] = [];
    if (lowLatency) args.push('--twitch-low-latency');
    // Note: our OAuth token is for the Helix API and is rejected by Twitch's GQL endpoint that
    // streamlink uses. Don't pass it — public stream playback works without it.
    // Append ',best' so if the exact quality name isn't found (e.g. '720p' vs '720p60'), streamlink falls back gracefully
    const qualityArg = (quality === 'best' || quality === 'worst') ? quality : `${quality},best`;
    args.push('--stream-url', `twitch.tv/${channel}`, qualityArg);
    return this.runStreamlink(args);
  }

  async listQualities(channel: string): Promise<string[]> {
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
