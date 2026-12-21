import { describe, expect, it } from 'vitest';
import {
  INITIAL_CONNECTION,
  nextBackoffMs,
  reduceConnection,
  type ConnectionSnapshot,
} from '../src/connection';

const after = (
  events: Parameters<typeof reduceConnection>[1][],
  start: ConnectionSnapshot = INITIAL_CONNECTION,
): ConnectionSnapshot => events.reduce(reduceConnection, start);

describe('reduceConnection', () => {
  it('goes live on the first successful subscribe without asking for a re-read', () => {
    const state = after([{ type: 'channel', status: 'SUBSCRIBED' }]);
    expect(state.state).toBe('live');
    expect(state.resync).toBe(false);
  });

  it('reports a drop and asks for a re-read only when it comes back', () => {
    const dropped = after([
      { type: 'channel', status: 'SUBSCRIBED' },
      { type: 'channel', status: 'CHANNEL_ERROR' },
    ]);
    expect(dropped.state).toBe('reconnecting');

    const back = reduceConnection(dropped, { type: 'channel', status: 'SUBSCRIBED' });
    expect(back.state).toBe('live');
    expect(back.resync).toBe(true);

    const settled = reduceConnection(back, { type: 'channel', status: 'SUBSCRIBED' });
    expect(settled.resync).toBe(false);
  });

  it('shows the browser going offline and recovers on the online event', () => {
    const offline = after([{ type: 'channel', status: 'SUBSCRIBED' }, { type: 'browser-offline' }]);
    expect(offline.state).toBe('offline');

    const back = reduceConnection(offline, { type: 'browser-online' });
    expect(back.state).toBe('reconnecting');

    const live = reduceConnection(back, { type: 'channel', status: 'SUBSCRIBED' });
    expect(live.resync).toBe(true);
  });

  it('stays offline while the socket also fails', () => {
    const state = after([
      { type: 'channel', status: 'SUBSCRIBED' },
      { type: 'browser-offline' },
      { type: 'channel', status: 'TIMED_OUT' },
    ]);
    expect(state.state).toBe('offline');
  });

  it('counts attempts and resets them once live', () => {
    const failed = after([
      { type: 'channel', status: 'CHANNEL_ERROR' },
      { type: 'retry-scheduled' },
    ]);
    expect(failed.attempts).toBe(2);

    const live = reduceConnection(failed, { type: 'channel', status: 'SUBSCRIBED' });
    expect(live.attempts).toBe(0);
  });
});

describe('nextBackoffMs', () => {
  it('grows exponentially and stays under the cap', () => {
    const values = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((attempt) =>
      nextBackoffMs(attempt, { random: () => 1 }),
    );
    expect(values[0]).toBe(1_000);
    expect(values[1]).toBe(2_000);
    expect(values[3]).toBe(8_000);
    expect(Math.max(...values)).toBeLessThanOrEqual(30_000);
  });

  it('never returns less than half of the ceiling', () => {
    expect(nextBackoffMs(4, { random: () => 0 })).toBe(8_000);
    expect(nextBackoffMs(4, { random: () => 0.5 })).toBe(12_000);
  });

  it('clamps absurd attempt counts', () => {
    expect(nextBackoffMs(999, { random: () => 1 })).toBe(30_000);
  });
});
