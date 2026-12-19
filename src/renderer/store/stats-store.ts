import { create } from 'zustand';
import type { StreamStats } from '../../shared/types';

interface StatsState {
  /** Latest player stats per slot index; App fills it from the single `onStreamStats` listener. */
  stats: Record<number, StreamStats>;
  setStats: (idx: number, stats: StreamStats) => void;
  /** Slots `a` and `b` trade streams: their stats go along. */
  swapStats: (a: number, b: number) => void;
}

export const statsStore = create<StatsState>((set) => ({
  stats: {},
  setStats: (idx, stats) => set(s => ({ stats: { ...s.stats, [idx]: stats } })),
  swapStats: (a, b) => set(s => {
    const stats = { ...s.stats };
    delete stats[a];
    delete stats[b];
    if (s.stats[b]) stats[a] = s.stats[b];
    if (s.stats[a]) stats[b] = s.stats[a];
    return { stats };
  }),
}));
