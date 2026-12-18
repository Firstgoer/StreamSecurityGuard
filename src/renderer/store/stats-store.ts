import { create } from 'zustand';
import type { StreamStats } from '../../shared/types';

interface StatsState {
  /** Latest player stats per slot index; App fills it from the single `onStreamStats` listener. */
  stats: Record<number, StreamStats>;
  setStats: (idx: number, stats: StreamStats) => void;
}

export const statsStore = create<StatsState>((set) => ({
  stats: {},
  setStats: (idx, stats) => set(s => ({ stats: { ...s.stats, [idx]: stats } })),
}));
