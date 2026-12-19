import { computeDelay, playlistServerTimeMs, ClockOffset, CLOCK_TOLERANCE_MS, broadcasterLagMs, LATENCY_TAG_SCAN_BYTES } from '../../src/stream-view/delay';

const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);

describe('computeDelay', () => {
  it('measures from the playing frame’s program date, not from the sync point', () => {
    // 14.5 s behind real time, even though hls.js says it sits on its sync point.
    expect(computeDelay(NOW, new Date(NOW - 14_500), 100, 100)).toBe(14.5);
  });

  it('rounds to two decimals', () => {
    expect(computeDelay(NOW, new Date(NOW - 3_333), null, 0)).toBe(3.33);
  });

  it('reads a date slightly in the future (clock ahead of Twitch) as live', () => {
    expect(computeDelay(NOW, new Date(NOW + 800), null, 0)).toBe(0);
  });

  it('falls back to the sync point distance without a program date', () => {
    expect(computeDelay(NOW, null, 52.4, 50)).toBe(2.4);
    expect(computeDelay(NOW, undefined, 52.4, 50)).toBe(2.4);
  });

  it('ignores an invalid date and uses the fallback', () => {
    expect(computeDelay(NOW, new Date(NaN), 12, 10)).toBe(2);
    expect(computeDelay(NOW, new Date(0), 12, 10)).toBe(2);
  });

  it('returns null when nothing usable is known', () => {
    expect(computeDelay(NOW, null, null, 10)).toBeNull();
    expect(computeDelay(NOW, null, Infinity, 10)).toBeNull();
    expect(computeDelay(NOW, null, 10, NaN)).toBeNull();
    // The fallback ahead of the sync point is not a delay.
    expect(computeDelay(NOW, null, 10, 12)).toBeNull();
  });
});

describe('computeDelay with corrections', () => {
  it('adds the broadcaster-to-Twitch lag when known', () => {
    expect(computeDelay(NOW, new Date(NOW - 2_300), null, 0, 6_700)).toBe(9);
  });

  it('ignores the lag on the fallback path (no program date)', () => {
    expect(computeDelay(NOW, null, 12, 10, 6_700)).toBe(2);
  });
});

describe('playlistServerTimeMs', () => {
  it('reads X-SERVER-TIME from the playlist-creation date range', () => {
    const playlist = '#EXTM3U\n#EXT-X-DATERANGE:ID="playlist-creation-1797722697",CLASS="timestamp",START-DATE="2026-12-19T23:24:57.131Z",END-ON-NEXT=YES,X-SERVER-TIME="1797722697.13"\n';
    expect(playlistServerTimeMs(playlist)).toBe(1797722697130);
  });

  it('takes the newest when a refreshed playlist keeps older ones', () => {
    const playlist = [
      '#EXT-X-DATERANGE:ID="playlist-creation-1797723004",CLASS="timestamp",X-SERVER-TIME="1797723004.61"',
      '#EXTINF:2.000,live',
      '#EXT-X-DATERANGE:ID="playlist-creation-1797723026",CLASS="timestamp",X-SERVER-TIME="1797723026.50"',
    ].join('\n');
    expect(playlistServerTimeMs(playlist)).toBe(1797723026500);
  });

  it('is null without one', () => {
    expect(playlistServerTimeMs('#EXTM3U\n#EXTINF:2.000,live\n')).toBeNull();
    expect(playlistServerTimeMs('X-SERVER-TIME="0"')).toBeNull();
  });
});

describe('ClockOffset', () => {
  it('is 0 before any sample', () => {
    expect(new ClockOffset().ms).toBe(0);
  });

  it('measures server minus the local time halfway through the request', () => {
    const c = new ClockOffset();
    // Local clock 9 s slow: the server says 109 000 while the request ran 99 900–100 100.
    c.add(109_000, 99_900, 100_100);
    expect(c.ms).toBe(9_000);
  });

  it('uses the median of the last samples, so one slow request does not move it', () => {
    const c = new ClockOffset(5);
    for (const s of [9_000, 9_100, 8_900, 15_000, 9_050]) c.add(s, 0, 0);
    expect(c.ms).toBe(9_050);
    // Only the last 5 count: five new samples replace them all, outlier included.
    for (const s of [7_000, 7_100, 6_900, 7_000, 7_050]) c.add(s, 0, 0);
    expect(c.ms).toBe(7_000);
  });

  it('averages the middle pair for an even count, and resets', () => {
    const c = new ClockOffset();
    c.add(2_000, 0, 0);
    c.add(4_000, 0, 0);
    expect(c.ms).toBe(3_000);
    c.add(NaN, 0, 0);
    expect(c.ms).toBe(3_000);
    c.reset();
    expect(c.ms).toBe(0);
  });
});

describe('ClockOffset tolerance', () => {
  it('leaves a clock within CLOCK_TOLERANCE_MS alone (server time is written early)', () => {
    const c = new ClockOffset();
    c.add(-450, 0, 0);
    expect(c.ms).toBe(0);
    const slow = new ClockOffset();
    slow.add(CLOCK_TOLERANCE_MS + 1, 0, 0);
    expect(slow.ms).toBe(CLOCK_TOLERANCE_MS + 1);
    const fast = new ClockOffset();
    fast.add(-5_000, 0, 0);
    expect(fast.ms).toBe(-5_000);
  });
});

describe('broadcasterLagMs', () => {
  const segment = (tag: string, before = 'ID3....urn:twitch:id3') =>
    new TextEncoder().encode(before + tag + '\u0000mdat...').buffer as ArrayBuffer;

  it('is ingest_r minus broadc_s when the broadcaster sends its time', () => {
    const tag = '{"cmd":"ld_lat_data","broadc_r":0,"broadc_s":1797722687000,"ingest_r":1797722693673,"ingest_s":0,"transc_r":1797722693778}';
    expect(broadcasterLagMs(segment(tag))).toBe(6_673);
  });

  it('is null when the broadcaster time is 0 (OBS), missing, broken or implausible', () => {
    expect(broadcasterLagMs(segment('{"cmd":"ld_lat_data","broadc_r":0,"broadc_s":0,"ingest_r":1797722693673}'))).toBeNull();
    expect(broadcasterLagMs(segment('no tag here'))).toBeNull();
    expect(broadcasterLagMs(segment('{"cmd":"ld_lat_data","broadc_s":5,"ingest_r":"x"}'))).toBeNull();
    expect(broadcasterLagMs(segment('{"cmd":"ld_lat_data","broadc_s":200000,"ingest_r":1}'))).toBeNull();
    expect(broadcasterLagMs(segment('{"cmd":"ld_lat_data","broadc_s":1,"ingest_r":300000}'))).toBeNull();
    expect(broadcasterLagMs(segment('{"cmd":"ld_lat_data","broadc_s":1,"ingest_r":2,bad}'))).toBeNull();
  });

  it('only looks at the start of the segment', () => {
    const tag = '{"cmd":"ld_lat_data","broadc_s":1000,"ingest_r":2000}';
    expect(broadcasterLagMs(segment(tag, 'x'.repeat(LATENCY_TAG_SCAN_BYTES)))).toBeNull();
  });
});
