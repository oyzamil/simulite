import { describe, expect, it } from 'vitest';
import simulite, { click, SimuliteError } from '../src';
import { mount, record } from './helpers';

describe('engine', () => {
  it('first method that does not throw wins when no verify', async () => {
    const b = mount('<button>x</button>');
    const r = await click(b);
    expect(r.ok).toBe(true);
    expect(r.method).toBe('native');
  });

  it('falls through methods that throw', async () => {
    const b = mount<HTMLButtonElement>('<button>x</button>');
    b.click = () => {
      throw new Error('boom');
    };
    let clicked = 0;
    b.addEventListener('click', () => clicked++);
    const r = await click(b);
    expect(r.method).toBe('pointer');
    expect(r.attempts[0]).toMatchObject({ method: 'native', ok: false, error: 'boom' });
    expect(clicked).toBe(1);
  });

  it('verify drives the cascade', async () => {
    const b = mount('<button>x</button>');
    let flag = false;
    b.addEventListener('pointerdown', () => (flag = true));
    const r = await click(b, { verify: () => flag });
    expect(r.method).toBe('pointer');
    expect(r.attempts.map((a) => a.method)).toEqual(['native', 'pointer']);
  });

  it('requested method runs first, rest follow', async () => {
    const b = mount('<button>x</button>');
    const r = await click(b, { method: 'event', verify: () => false });
    expect(r.ok).toBe(false);
    expect(r.attempts[0].method).toBe('event');
    expect(r.attempts.length).toBeGreaterThan(3);
  });

  it('method array sets order', async () => {
    const b = mount('<button>x</button>');
    const r = await click(b, { method: ['mouse', 'event'], verify: () => false });
    expect(r.attempts.slice(0, 2).map((a) => a.method)).toEqual(['mouse', 'event']);
  });

  it('strict locks to requested method', async () => {
    const b = mount('<button>x</button>');
    const r = await click(b, { method: 'event', strict: true, verify: () => false });
    expect(r.ok).toBe(false);
    expect(r.attempts).toHaveLength(1);
  });

  it('unknown method rejects with SimuliteError', async () => {
    const b = mount('<button>x</button>');
    await expect(click(b, { method: 'nope' as any })).rejects.toBeInstanceOf(SimuliteError);
  });

  it('missing target rejects', async () => {
    await expect(click({} as any)).rejects.toBeInstanceOf(SimuliteError);
  });

  it('skips layout + cdp methods in jsdom, records skip', async () => {
    const b = mount('<button>x</button>');
    const r = await click(b, { verify: () => false });
    const byName = Object.fromEntries(r.attempts.map((a) => [a.method, a]));
    expect(byName.topmost).toMatchObject({ skipped: true, error: 'needs real layout' });
    expect(byName.cdp).toMatchObject({ skipped: true, error: 'no cdp adapter' });
  });

  it('disabled element fails actionability; force bypasses', async () => {
    const b = mount('<button disabled>x</button>');
    const r = await click(b);
    expect(r.ok).toBe(false);
    expect(r.attempts[0]).toMatchObject({ method: 'actionability', error: 'element is disabled' });
    const log = record(b, ['click']);
    const f = await click(b, { force: true, method: 'event', strict: true });
    expect(f.ok).toBe(true);
    expect(log.length).toBe(1);
  });

  it('hidden element fails actionability', async () => {
    const b = mount('<button style="display:none">x</button>');
    const r = await click(b);
    expect(r.attempts[0].error).toBe('element is not visible');
  });

  it('detached element fails', async () => {
    const b = mount('<button>x</button>');
    b.remove();
    const r = await click(b);
    expect(r.attempts[0].error).toBe('element is detached');
  });

  it('selector not found → retries then fails', async () => {
    const r = await click('#nope', { retries: 2, interval: 5 });
    expect(r.ok).toBe(false);
    expect(r.attempts).toHaveLength(3);
    expect(r.attempts.every((a) => a.method === 'resolve')).toBe(true);
  });

  it('selector appears later → retry succeeds', async () => {
    setTimeout(() => mount('<button id="late">x</button>'), 30);
    const r = await click('#late', { retries: 20, interval: 10 });
    expect(r.ok).toBe(true);
  });

  it('timeout caps retry rounds', async () => {
    const t = Date.now();
    const r = await click('#nope', { retries: 1000, interval: 20, timeout: 60 });
    expect(r.ok).toBe(false);
    expect(Date.now() - t).toBeLessThan(500);
  });

  it('throw:true throws with result attached', async () => {
    const err = await click('#nope', { throw: true }).catch((e) => e);
    expect(err).toBeInstanceOf(SimuliteError);
    expect(err.result.ok).toBe(false);
  });

  it('abort signal rejects', async () => {
    const b = mount('<button>x</button>');
    const ac = new AbortController();
    ac.abort();
    await expect(click(b, { signal: ac.signal })).rejects.toBeDefined();
  });

  it('configure sets global defaults', async () => {
    const b = mount('<button>x</button>');
    simulite.configure({ method: 'event', strict: true });
    const r = await click(b);
    expect(r.method).toBe('event');
    expect(r.attempts).toHaveLength(1);
  });

  it('object-form call works', async () => {
    const b = mount('<button>x</button>');
    const r = await click({ target: b, method: 'mouse', strict: true });
    expect(r.method).toBe('mouse');
  });
});
