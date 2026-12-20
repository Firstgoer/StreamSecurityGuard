import type { MinAutoQuality, Quality } from '../shared/types';
import { cleanQualityName, parseQualityName } from '../shared/quality';

/**
 * Rendition choice for the player on Twitch's multivariant playlist. Pure functions over hls.js
 * levels (indices into `hls.levels`), so they can be tested without hls.js. hls.js sorts its
 * levels by height, then frame rate, then bitrate, so a higher index is a higher rendition: caps
 * (`autoLevelCapping`) and the comparisons below rely on that.
 */

/** The parts of an hls.js `Level` used here. */
export interface LevelLike {
  width: number;
  height: number;
  bitrate: number;
  /** hls.js's peak bitrate (what its minAutoBitrate is compared with); absent: `bitrate`. */
  maxBitrate?: number;
  frameRate?: number;
  name?: string;
  attrs?: Record<string, string | undefined>;
}

/** The tile the player fills: its CSS size and the screen's devicePixelRatio. */
export interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

/**
 * A level may be this much smaller than the picture it fills (a 10 % upscale is invisible):
 * a 1080 px tall tile at DPR 1 still takes 1080p, not "above 1080p", and a 200 px one 160p's
 * neighbour only when it really needs it.
 */
export const FIT_TOLERANCE = 0.9;

const AUDIO_ONLY = 'audio_only';

/**
 * Twitch's name for a level: its IVS-NAME ('1080p60', '480p'), else the NAME attribute without
 * ' (source)', else one made from its height and frame rate. '' for a level without video.
 */
export function levelName(level: LevelLike): string {
  const ivs = level.attrs?.['IVS-NAME'];
  if (ivs) return cleanQualityName(ivs);
  const named = level.name ? cleanQualityName(level.name) : '';
  if (named && (parseQualityName(named) || named === AUDIO_ONLY)) return named;
  if (!(level.height > 0)) return named;
  const fps = level.frameRate && level.frameRate > 30.5 ? String(Math.round(level.frameRate)) : '';
  return `${level.height}p${fps}`;
}

/** True for a level with a picture (hls.js drops audio-only levels already; this is a backstop). */
function isVideo(level: LevelLike): boolean {
  return level.height > 0 && levelName(level) !== AUDIO_ONLY;
}

function fpsOf(level: LevelLike): number {
  return level.frameRate && level.frameRate > 0 ? level.frameRate : 30;
}

/**
 * Indices of vertical (portrait, taller than wide) renditions to drop: Twitch can publish a
 * phone-format copy of a stream next to the normal one, and being taller it would rank as "best"
 * (and could be picked by Auto / Match tile size), showing a narrow picture in a wide tile. Only
 * when the stream also has landscape renditions; a vertical-only stream keeps them. Highest index
 * first, ready for hls.removeLevel.
 */
export function portraitLevelsToDrop(levels: readonly LevelLike[]): number[] {
  const portrait = (l: LevelLike) => l.width > 0 && l.height > l.width;
  const video = levels.map((level, i) => ({ level, i })).filter(({ level }) => isVideo(level));
  if (!video.some(({ level }) => !portrait(level))) return [];
  return video.filter(({ level }) => portrait(level)).map(({ i }) => i).sort((a, b) => b - a);
}

/** Indices of the video levels, lowest first (height, then frame rate, then bitrate). */
export function videoOrder(levels: readonly LevelLike[]): number[] {
  return levels
    .map((level, i) => ({ level, i }))
    .filter(({ level }) => isVideo(level))
    .sort((a, b) => a.level.height - b.level.height || fpsOf(a.level) - fpsOf(b.level) || a.level.bitrate - b.level.bitrate)
    .map(({ i }) => i);
}

/** The levels' rendition names, highest first, without duplicates or audio_only. */
export function levelNames(levels: readonly LevelLike[]): string[] {
  const names = videoOrder(levels).reverse().map(i => levelName(levels[i]));
  return names.filter((n, i) => n !== '' && names.indexOf(n) === i);
}

/**
 * The level for a named quality: the level with that name, else the nearest lower one (by height,
 * then frame rate: '720p60' on a channel with only 720p30 takes 720p30), else the lowest. -1 when
 * there is no video level.
 */
export function namedLevel(levels: readonly LevelLike[], name: string): number {
  const order = videoOrder(levels);
  if (order.length === 0) return -1;
  const exact = order.find(i => levelName(levels[i]) === name);
  if (exact !== undefined) return exact;
  const wanted = parseQualityName(name);
  if (!wanted) return order[order.length - 1];
  const lower = order.filter(i => {
    const l = levels[i];
    return l.height < wanted.height || (l.height === wanted.height && fpsOf(l) <= wanted.fps + 0.5);
  });
  return lower.length > 0 ? lower[lower.length - 1] : order[0];
}

/**
 * The lowest level that fills `viewport` without visible upscaling, else the highest. The picture
 * is letterboxed into the tile (object-fit: contain), so the level's height is compared with the
 * height the picture really gets, in device pixels (CSS size × devicePixelRatio). -1 without video.
 */
export function fitLevel(levels: readonly LevelLike[], viewport: Viewport): number {
  const order = videoOrder(levels);
  if (order.length === 0) return -1;
  const dpr = viewport.dpr > 0 ? viewport.dpr : 1;
  for (const i of order) {
    const l = levels[i];
    const aspect = l.width > 0 ? l.width / l.height : 16 / 9;
    const shownHeight = Math.min(viewport.height, viewport.width / aspect) * dpr;
    if (l.height >= shownHeight * FIT_TOLERANCE) return i;
  }
  return order[order.length - 1];
}

/**
 * The lowest level Auto / Match tile size may use for `min`: the lowest level at least that tall,
 * else (a channel whose renditions are all smaller) the highest. -1 for 'any' or without video.
 */
export function floorLevel(levels: readonly LevelLike[], min: MinAutoQuality = 'any'): number {
  const wanted = min === 'any' ? null : parseQualityName(min);
  const order = videoOrder(levels);
  if (!wanted || order.length === 0) return -1;
  const fit = order.find(i => levels[i].height >= wanted.height);
  return fit ?? order[order.length - 1];
}

/**
 * hls.js's `minAutoBitrate` for a floor level: its ABR never picks a level whose peak bitrate is
 * below it. 0 (no floor) for -1.
 */
export function floorBitrate(levels: readonly LevelLike[], floor: number): number {
  const level = floor >= 0 ? levels[floor] : undefined;
  return level ? level.maxBitrate ?? level.bitrate : 0;
}

/**
 * How a quality maps onto hls.js:
 * - `pinned`: manual level (`best`, `worst`, a name).
 * - `abr`: hls.js picks by bandwidth, capped at `cap` (-1: uncapped, 'auto'; the fit level,
 *   'match'), and `target` is the level the tile's size calls for (never below the Lowest auto
 *   quality floor): the start level, and where the player jumps when the tile grows (see
 *   resizeAction).
 */
export type LevelPlan =
  | { kind: 'pinned'; level: number }
  | { kind: 'abr'; cap: number; target: number };

export function planQuality(quality: Quality, levels: readonly LevelLike[], viewport: Viewport, min: MinAutoQuality = 'any'): LevelPlan {
  const order = videoOrder(levels);
  if (quality === 'auto' || quality === 'match') {
    // The floor (Lowest auto quality) lifts both the target and Match's cap: never below it.
    const target = Math.max(fitLevel(levels, viewport), floorLevel(levels, min));
    return { kind: 'abr', cap: quality === 'match' ? target : -1, target };
  }
  if (quality === 'worst') return { kind: 'pinned', level: order.length ? order[0] : -1 };
  if (quality === 'best') return { kind: 'pinned', level: order.length ? order[order.length - 1] : -1 };
  return { kind: 'pinned', level: namedLevel(levels, quality) };
}

/**
 * What to tell hls.js. `pin`: `nextLevel = level` (switch at the next fragment, flushing the
 * buffer ahead: no reload, no black frame). `abr`: `autoLevelCapping = cap`, then either
 * `force` (`nextAutoLevel = force; nextLevel = -1`: ABR stays on, but the next fragment comes at
 * that level at once) or, with `force` null, a quiet hand-back to ABR (`loadLevel = -1`, no flush:
 * what is buffered plays out first).
 */
export type LevelAction =
  | { kind: 'none' }
  | { kind: 'pin'; level: number }
  | { kind: 'abr'; cap: number; force: number | null };

/**
 * The quality setting changed while playing. Entering ABR jumps up to the target when the
 * current level is below it; above it, the current level plays on and ABR (or the new cap) takes
 * it down gently.
 */
export function qualityChangeAction(plan: LevelPlan, currentLevel: number): LevelAction {
  if (plan.kind === 'pinned') return plan.level < 0 ? { kind: 'none' } : { kind: 'pin', level: plan.level };
  return { kind: 'abr', cap: plan.cap, force: currentLevel < plan.target ? plan.target : null };
}

/**
 * The tile changed size (became main, quick look, swap, window resize). A tile that grows jumps
 * to the level its new size calls for at once, instead of waiting for ABR to climb a level at a
 * time; one that shrinks only lowers the cap ('match'), so the buffered higher-quality fragments
 * play out and ABR steps down at its own pace. A pinned quality ignores the size.
 */
export function resizeAction(prev: LevelPlan, next: LevelPlan, currentLevel: number): LevelAction {
  if (prev.kind !== 'abr' || next.kind !== 'abr') return { kind: 'none' };
  if (next.target > prev.target) {
    return { kind: 'abr', cap: next.cap, force: currentLevel < next.target ? next.target : null };
  }
  if (next.cap !== prev.cap) return { kind: 'abr', cap: next.cap, force: null };
  return { kind: 'none' };
}
