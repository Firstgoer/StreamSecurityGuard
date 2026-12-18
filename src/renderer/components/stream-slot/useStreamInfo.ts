import { useEffect, useRef, useState } from 'react';
import type { StreamInfo } from '../../../shared/types';

import type { ElectronAPI } from '../../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** Fetch at most this often per channel. */
const INFO_THROTTLE_MS = 30_000;

/**
 * Viewer count and uptime of `channel`, fetched while `active` (the main tile is hovered),
 * at most every 30 s. While active and loaded it re-renders every second so the uptime ticks.
 */
export function useStreamInfo(channel: string | null, active: boolean): { loading: boolean; info: StreamInfo | null } {
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<StreamInfo | null>(null);
  const [, setTick] = useState(0);
  const fetchedAtRef = useRef(0);
  // Channel the cached info (and its throttle) belongs to.
  const channelRef = useRef<string | null>(channel);

  useEffect(() => {
    // A new channel in this tile: drop the old channel's info and throttle.
    if (channelRef.current !== channel) {
      channelRef.current = channel;
      fetchedAtRef.current = 0;
      setInfo(null);
      setLoading(false);
    }
    if (!active || !channel) return;
    if (Date.now() - fetchedAtRef.current < INFO_THROTTLE_MS) return;
    fetchedAtRef.current = Date.now();
    setLoading(true);
    window.electronAPI.getStreamInfo(channel).then((result) => {
      // Ignore a late answer for a channel this tile no longer shows.
      if (channelRef.current !== channel) return;
      setInfo(result ?? null);
      setLoading(false);
    });
  }, [active, channel]);

  useEffect(() => {
    if (!active || !info) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [active, info]);

  return { loading, info };
}
