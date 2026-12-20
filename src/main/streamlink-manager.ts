import { execFile, ChildProcess } from 'child_process';
import type { Quality, StreamMeta } from '../shared/types';
import { cleanQualityName, namedQualities, parseQualityName } from '../shared/quality';

/** What one `streamlink --json` run says about a live stream. */
export interface ResolvedStream {
  /** Twitch's multivariant playlist (every rendition), or null when streamlink gave none. */
  master: string | null;
  /** Each rendition's own playlist by clean name ('1080p60', 'best', 'worst'; ' (source)' stripped). */
  streams: Record<string, string>;
  /** Rendition names (no best/worst/audio_only), highest first. */
  qualities: Quality[];
  meta: StreamMeta;
}

/** The `error` streamlink --json printed on stdout, or '' when there is none. */
function jsonError(stdout: string | undefined): string {
  try {
    const data = JSON.parse(stdout ?? '');
    return typeof data?.error === 'string' ? data.error : '';
  } catch { return ''; }
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Read streamlink's --json output; throws on output that is not a stream list. */
export function parseStreamlinkJson(stdout: string): ResolvedStream {
  let data: { streams?: Record<string, { url?: unknown; master?: unknown }>; metadata?: Record<string, unknown> };
  try { data = JSON.parse(stdout); } catch { throw new Error(`Bad output: ${stdout.slice(0, 100)}`); }
  const streams: Record<string, string> = {};
  let master: string | null = null;
  for (const [key, s] of Object.entries(data?.streams ?? {})) {
    const url = str(s?.url);
    if (!url.startsWith('http')) continue;
    const name = cleanQualityName(key);
    if (!(name in streams)) streams[name] = url;
    const m = str(s?.master);
    if (!master && m.startsWith('http')) master = m;
  }
  if (Object.keys(streams).length === 0) throw new Error(`Bad output: ${stdout.slice(0, 100)}`);
  const meta = data.metadata ?? {};
  return {
    master,
    streams,
    qualities: namedQualities(Object.keys(streams)),
    meta: { title: str(meta.title).trim(), category: str(meta.category).trim(), author: str(meta.author).trim() },
  };
}

/**
 * The URL to play `quality` from: the multivariant playlist when there is one (the player then
 * picks the rendition itself), else that rendition's own playlist. Without one, the nearest lower
 * rendition, else 'best'.
 */
export function playbackUrl(resolved: ResolvedStream, quality: Quality): { url: string; master: boolean } {
  if (resolved.master) return { url: resolved.master, master: true };
  const { streams } = resolved;
  if (streams[quality]) return { url: streams[quality], master: false };
  const wanted = parseQualityName(quality);
  if (wanted) {
    const lower = resolved.qualities.find(q => {
      const s = parseQualityName(q)!;
      return s.height < wanted.height || (s.height === wanted.height && s.fps <= wanted.fps);
    });
    if (lower) return { url: streams[lower], master: false };
  }
  return { url: streams.best ?? Object.values(streams)[0], master: false };
}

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
   * Ask streamlink about `channel` (one `streamlink --json` run): the multivariant playlist with
   * every rendition, each rendition's own playlist, and the stream's title and category. With a
   * `slotIndex`, the slot's previous streamlink run is killed first and this run can be ended with
   * killSlot; a superseded run rejects with CANCELLED. Streamlink never gets our Twitch token (it
   * only works for Helix, see AGENTS.md).
   * Rejects with STREAM_OFFLINE, UNAUTHORIZED, NETWORK_ERROR or NOT_FOUND (streamlink exit code 1,
   * told apart by its message), or execFile's own error (ENOENT: streamlink missing).
   */
  async resolve(channel: string, lowLatency = false, slotIndex?: number): Promise<ResolvedStream> {
    const gen = slotIndex === undefined ? 0 : this.bumpSlot(slotIndex);
    await this.binaryReady;
    if (slotIndex !== undefined && this.slotGeneration.get(slotIndex) !== gen) throw cancelled();
    const args: string[] = [];
    // Only affects streamlink's own HLS client, which --json does not use: the player's
    // hls.js config does the real work (stream-view/hls-config.ts). Kept as it costs nothing.
    if (lowLatency) args.push('--twitch-low-latency');
    args.push('--json', `twitch.tv/${channel}`);
    const stdout = await this.runStreamlink(args, slotIndex);
    return parseStreamlinkJson(stdout);
  }

  /** Kill the slot's running process (if any) and start a new generation. */
  private bumpSlot(slotIndex: number): number {
    this.killSlot(slotIndex);
    return this.slotGeneration.get(slotIndex) as number;
  }

  private runStreamlink(args: string[], slotIndex?: number): Promise<string> {
    return new Promise((resolve, reject) => {
      console.log('[streamlink]', args.join(' '));
      const child: ChildProcess = execFile(this.binary, args, { timeout: 15000, env: this.env, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (slotIndex !== undefined) {
          // Killed or replaced by a newer start: drop the result.
          if (this.processes.get(slotIndex) !== child) return reject(cancelled());
          this.processes.delete(slotIndex);
        }
        if (stderr) console.warn('[streamlink] stderr:', stderr.trim());
        if (err) {
          if ((err as { code?: unknown }).code === 1) {
            // With --json streamlink prints its error as {"error": "..."} on stdout.
            const message = `${jsonError(stdout)}\n${stderr ?? ''}`;
            // Twitch refused the request. Our own token is never passed to streamlink, so there
            // is nothing to refresh: it is a plain error for this slot.
            if (/unauthorized/i.test(message)) return reject(new Error('UNAUTHORIZED'));
            if (/nameresolutionerror|failed to resolve|getaddrinfo|max retries exceeded|unable to open url|nodename nor servname/i.test(message)) {
              return reject(new Error('NETWORK_ERROR'));
            }
            // Not a Twitch channel URL streamlink understands (a name with characters Twitch never uses).
            if (/no plugin can handle url/i.test(message)) return reject(new Error('NOT_FOUND'));
            return reject(new Error('STREAM_OFFLINE'));
          }
          console.error('[streamlink] failed:', err.message);
          return reject(err);
        }
        resolve(stdout);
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
