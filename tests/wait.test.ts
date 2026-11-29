import { describe, expect, it } from 'vitest';
import { retry, SimuliteError, sleep, waitFor } from '../src';
import { mount } from './helpers';

describe('waitFor', () => {
  it('resolves selector once it appears', async () => {
    setTimeout(() => mount('<p id="late">x</p>'), 30);
    const el = await waitFor('#late', { interval: 10 });
    expect(el.id).toBe('late');
  });
  it('resolves truthy fn value', async () => {
    let n = 0;
    expect(await waitFor(() => (++n > 3 ? n : 0), { interval: 1 })).toBe(4);
  });
  it('times out with SimuliteError', async () => {
    await expect(waitFor('#never', { timeout: 40, interval: 10 })).rejects.toBeInstanceOf(SimuliteError);
  });
  it('abort', async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 20);
    await expect(waitFor('#never', { signal: ac.signal, interval: 10 })).rejects.toBeDefined();
  });
});

describe('retry', () => {
  it('retries until success', async () => {
    let n = 0;
    const v = await retry(() => {
      if (++n < 3) throw new Error('no');
      return 'ok';
    }, { delay: 1, backoff: 1 });
    expect(v).toBe('ok');
    expect(n).toBe(3);
  });
  it('gives up after retries', async () => {
    let n = 0;
    await expect(retry(() => { n++; throw new Error('x'); }, { retries: 2, delay: 1 })).rejects.toThrow('x');
    expect(n).toBe(3);
  });
  it('shouldRetry=false stops early', async () => {
    let n = 0;
    await expect(retry(() => { n++; throw new Error('x'); }, { delay: 1, shouldRetry: () => false })).rejects.toThrow();
    expect(n).toBe(1);
  });
  it('backoff grows', async () => {
    const stamps: number[] = [];
    await retry(() => { stamps.push(performance.now()); if (stamps.length < 3) throw new Error('x'); }, { delay: 20, backoff: 2 });
    expect(stamps[2] - stamps[1]).toBeGreaterThan(stamps[1] - stamps[0]);
  });
});

describe('sleep', () => {
  it('waits', async () => {
    const t = performance.now();
    await sleep(30);
    expect(performance.now() - t).toBeGreaterThanOrEqual(25);
  });
});
