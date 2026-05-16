import { execFile, ChildProcess } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import * as crypto from 'crypto';
import { Quality } from '../shared/types';

export class StreamlinkManager {
  private processes = new Map<number, ChildProcess>();

  async getHlsUrl(channel: string, quality: Quality, token: string): Promise<string> {
    const tmpPath = path.join(os.tmpdir(), `sl-cfg-${crypto.randomUUID()}.conf`);
    try {
      await fs.writeFile(tmpPath, `twitch-api-header=Authorization=OAuth ${token}\n`, { mode: 0o600 });
      return await this.runStreamlink(['--config', tmpPath, '--stream-url', `twitch.tv/${channel}`, quality]);
    } finally {
      await fs.unlink(tmpPath).catch(() => {});
    }
  }

  private runStreamlink(args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile('streamlink', args, { timeout: 15000 }, (err, stdout, stderr) => {
        if (err) return reject(err);
        const url = stdout.trim();
        if (!url.startsWith('http')) return reject(new Error(`Unexpected streamlink output: ${stderr}`));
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
