import { describe, expect, it } from 'vitest';
import simulite, { check, clear, dbclick, dblclick, fill, hover, longpress, rightclick, toggle, uncheck, unhover } from '../src';
import { mockCdp, mount, record, stubRect } from './helpers';

const names = (log: { type: string }[]) => log.map((l) => l.type);

describe('dblclick', () => {
  it('sequence: two clicks (detail 1,2) then dblclick', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['click', 'dblclick']);
    const r = await dblclick(b, { method: 'sequence', strict: true });
    expect(r.ok).toBe(true);
    expect(names(log)).toEqual(['click', 'click', 'dblclick']);
    expect(log.map((l) => l.e.detail)).toEqual([1, 2, 2]);
  });
  it('native + event + touch variants', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['dblclick']);
    for (const method of ['native', 'event', 'touch'] as const) {
      expect((await dblclick(b, { method, strict: true })).ok).toBe(true);
    }
    expect(log).toHaveLength(3);
  });
  it('dbclick alias is the same fn', () => {
    expect(dbclick).toBe(dblclick);
    expect(simulite.dbclick).toBe(dblclick);
  });
  it('cdp sends clickCount 1 then 2', async () => {
    const b = mount('<button>x</button>');
    const { calls, adapter } = mockCdp();
    await dblclick(b, { method: 'cdp', strict: true, cdp: adapter });
    const counts = calls.filter((c) => c[1].type === 'mousePressed').map((c) => c[1].clickCount);
    expect(counts).toEqual([1, 2]);
  });
});

describe('rightclick', () => {
  it('sequence ends with contextmenu button 2', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['mousedown', 'mouseup', 'auxclick', 'contextmenu']);
    await rightclick(b, { method: 'sequence', strict: true });
    expect(names(log)).toEqual(['mousedown', 'mouseup', 'auxclick', 'contextmenu']);
    expect(log.every((l) => l.e.button === 2)).toBe(true);
  });
  it('event + keyboard', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['contextmenu', 'keydown']);
    await rightclick(b, { method: 'event', strict: true });
    await rightclick(b, { method: 'keyboard', strict: true });
    expect(names(log)).toEqual(['contextmenu', 'keydown', 'contextmenu']);
    expect(log[1].e.key).toBe('ContextMenu');
  });
  it('cdp uses right button', async () => {
    const b = mount('<button>x</button>');
    const { calls, adapter } = mockCdp();
    await rightclick(b, { method: 'cdp', strict: true, cdp: adapter });
    expect(calls.find((c) => c[1].type === 'mousePressed')[1].button).toBe('right');
  });
});

describe('longpress', () => {
  it('pointer holds for duration', async () => {
    const b = mount('<button>x</button>');
    const t: Record<string, number> = {};
    b.addEventListener('pointerdown', () => (t.down = performance.now()));
    b.addEventListener('pointerup', () => (t.up = performance.now()));
    const click = record(b, ['click']);
    const r = await longpress(b, { method: 'pointer', strict: true, duration: 60 });
    expect(r.ok).toBe(true);
    expect(t.up - t.down).toBeGreaterThanOrEqual(55);
    expect(click).toHaveLength(0);
  });
  it('default duration 500', async () => {
    const b = mount('<button>x</button>');
    const t: Record<string, number> = {};
    b.addEventListener('mousedown', () => (t.down = performance.now()));
    b.addEventListener('mouseup', () => (t.up = performance.now()));
    await longpress(b, { method: 'mouse', strict: true });
    expect(t.up - t.down).toBeGreaterThanOrEqual(480);
  });
  it('touch fires contextmenu when held >= 500', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['touchstart', 'contextmenu', 'touchend']);
    await longpress(b, { method: 'touch', strict: true, duration: 500 });
    expect(names(log)).toEqual(['touchstart', 'contextmenu', 'touchend']);
  });
  it('abort mid-hold fires pointercancel and rejects (no fallback)', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['pointerdown', 'pointerup', 'pointercancel', 'mousedown']);
    const ac = new AbortController();
    const p = longpress(b, { duration: 1000, signal: ac.signal });
    setTimeout(() => ac.abort(), 30);
    await expect(p).rejects.toBeDefined();
    expect(names(log)).toContain('pointercancel');
    expect(names(log)).not.toContain('pointerup');
  });
  it('cdp press, hold, release', async () => {
    const b = mount('<button>x</button>');
    const { calls, adapter } = mockCdp();
    await longpress(b, { method: 'cdp', strict: true, cdp: adapter, duration: 20 });
    expect(calls.map((c) => c[1].type)).toEqual(['mouseMoved', 'mousePressed', 'mouseReleased']);
  });
});

describe('hover / unhover', () => {
  it('pointer fires enter on every ancestor', async () => {
    const outer = mount('<div id="o"><div id="i"><span id="t">x</span></div></div>');
    const log = record(document.body, ['mouseenter']);
    const seen: string[] = [];
    for (const id of ['o', 'i', 't']) document.getElementById(id)!.addEventListener('mouseenter', () => seen.push(id));
    await hover('#t', { method: 'pointer', strict: true });
    expect(seen).toEqual(['o', 'i', 't']);
    void log;
  });
  it('mouse and event variants', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['pointerover', 'mouseover', 'mousemove']);
    await hover(b, { method: 'mouse', strict: true });
    await hover(b, { method: 'event', strict: true });
    expect(names(log)).not.toContain('pointerover');
    expect(names(log).filter((n) => n === 'mouseover')).toHaveLength(2);
  });
  it('duration dwells', async () => {
    const b = mount('<button>x</button>');
    const t = performance.now();
    await hover(b, { duration: 50 });
    expect(performance.now() - t).toBeGreaterThanOrEqual(45);
  });
  it('unhover fires leave on ancestors, deepest first', async () => {
    mount('<div id="o"><span id="t">x</span></div>');
    const seen: string[] = [];
    for (const id of ['o', 't']) document.getElementById(id)!.addEventListener('mouseleave', () => seen.push(id));
    await unhover('#t', { method: 'pointer', strict: true });
    expect(seen).toEqual(['t', 'o']);
  });
  it('cdp hover moves to center', async () => {
    const b = mount('<button>x</button>');
    stubRect(b, { left: 0, top: 0, width: 10, height: 10 });
    const { calls, adapter } = mockCdp();
    await hover(b, { method: 'cdp', strict: true, cdp: adapter, layout: true, scrollIntoView: false });
    expect(calls[0][1]).toMatchObject({ type: 'mouseMoved', x: 5, y: 5 });
  });
});

describe('fill', () => {
  it('native-setter sets value, fires input + change', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['input', 'change']);
    const r = await fill(i, 'hello');
    expect(r.method).toBe('native-setter');
    expect(i.value).toBe('hello');
    expect(names(log)).toEqual(['input', 'change']);
  });
  it('bypasses a React-style value tracker', async () => {
    const i = mount<HTMLInputElement>('<input>');
    let tracked = '';
    // React overrides the instance `value` property to track changes.
    Object.defineProperty(i, 'value', {
      configurable: true,
      get: () => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.get!.call(i),
      set(v) {
        tracked = v; // swallowed: does not change the DOM value
      },
    });
    const r = await fill(i, 'react', { method: 'native-setter', strict: true });
    expect(r.ok).toBe(true);
    expect(i.value).toBe('react');
    expect(tracked).toBe('');
  });
  it('direct fails verify on tracked input; cascade then recovers', async () => {
    const i = mount<HTMLInputElement>('<input>');
    Object.defineProperty(i, 'value', {
      configurable: true,
      get: () => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.get!.call(i),
      set() {},
    });
    const r = await fill(i, 'x', { method: 'direct' });
    expect(r.attempts[0]).toMatchObject({ method: 'direct', ok: false, error: 'verify failed' });
    expect(r.ok).toBe(true);
  });
  it('typing: per-key events, delay, replaces existing', async () => {
    const i = mount<HTMLInputElement>('<input value="old">');
    const log = record(i, ['keydown', 'beforeinput', 'input', 'keyup', 'change']);
    const t = performance.now();
    const r = await fill(i, 'abc', { method: 'typing', strict: true, delay: 15 });
    expect(r.ok).toBe(true);
    expect(i.value).toBe('abc');
    expect(names(log).filter((n) => n === 'keydown')).toHaveLength(3);
    expect(names(log).at(-1)).toBe('change');
    expect(performance.now() - t).toBeGreaterThanOrEqual(40);
  });
  it('typing respects maxlength', async () => {
    const i = mount<HTMLInputElement>('<input maxlength="2">');
    const r = await fill(i, 'abcd', { method: 'typing', strict: true });
    expect(i.value).toBe('ab');
    expect(r.ok).toBe(false); // verify: value != requested
  });
  it('typing: beforeinput preventDefault blocks char', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.addEventListener('beforeinput', (e) => e.preventDefault());
    await fill(i, 'abc', { method: 'typing', strict: true });
    expect(i.value).toBe('');
  });
  it('textarea', async () => {
    const t = mount<HTMLTextAreaElement>('<textarea></textarea>');
    expect((await fill(t, 'multi\nline')).ok).toBe(true);
    expect(t.value).toBe('multi\nline');
  });
  it('number coerces to string', async () => {
    const i = mount<HTMLInputElement>('<input>');
    await fill(i, 42);
    expect(i.value).toBe('42');
  });
  it('contenteditable cascades: exec-command fails in jsdom → content-editable', async () => {
    const d = mount('<div contenteditable="true"></div>');
    const r = await fill(d, 'edit');
    expect(r.method).toBe('content-editable');
    expect(d.textContent).toBe('edit');
    const skipped = r.attempts.filter((a) => a.skipped).map((a) => a.method);
    expect(skipped).toEqual(expect.arrayContaining(['native-setter', 'typing', 'direct']));
  });
  it('non-fillable element fails cleanly', async () => {
    const d = mount('<div>x</div>');
    const r = await fill(d, 'v');
    expect(r.ok).toBe(false);
  });
  it('object form', async () => {
    const i = mount<HTMLInputElement>('<input>');
    await fill({ target: i, value: 'obj' });
    expect(i.value).toBe('obj');
  });
  it('clear empties', async () => {
    const i = mount<HTMLInputElement>('<input value="abc">');
    const r = await clear(i);
    expect(r.ok).toBe(true);
    expect(i.value).toBe('');
  });
  it('cdp: insertText', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const { calls, adapter } = mockCdp();
    const r = await fill(i, 'trusted', { method: 'cdp', strict: true, cdp: adapter, verify: () => true });
    expect(r.ok).toBe(true);
    expect(calls).toEqual([['text', 'trusted']]);
  });
});

describe('check / uncheck / toggle', () => {
  it('check native', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox">');
    const r = await check(c);
    expect(c.checked).toBe(true);
    expect(r.method).toBe('click');
  });
  it('already checked → noop, no events', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox" checked>');
    const log = record(c, ['click', 'change']);
    const r = await check(c);
    expect(r).toMatchObject({ ok: true, method: 'noop' });
    expect(log).toHaveLength(0);
  });
  it('uncheck', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox" checked>');
    await uncheck(c);
    expect(c.checked).toBe(false);
  });
  it('cascades when click is swallowed (preventDefault)', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox">');
    c.addEventListener('click', (e) => e.preventDefault());
    const r = await check(c);
    expect(c.checked).toBe(true);
    expect(r.method).toBe('property');
  });
  it('label method', async () => {
    mount('<div><input id="c" type="checkbox"><label for="c">l</label></div>');
    const c = document.getElementById('c') as HTMLInputElement;
    const r = await check(c, { method: 'label', strict: true });
    expect(r.ok).toBe(true);
    expect(c.checked).toBe(true);
  });
  it('keyboard method (Space)', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox">');
    const log = record(c, ['keydown']);
    await check(c, { method: 'keyboard', strict: true });
    expect(c.checked).toBe(true);
    expect(log[0].e.key).toBe(' ');
  });
  it('property fires input + change', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox">');
    const log = record(c, ['input', 'change']);
    await check(c, { method: 'property', strict: true });
    expect(names(log)).toEqual(['input', 'change']);
  });
  it('radio check', async () => {
    mount('<div><input type="radio" name="g" id="a"><input type="radio" name="g" id="b"></div>');
    await check('#b');
    expect((document.getElementById('b') as HTMLInputElement).checked).toBe(true);
    await check('#a');
    expect((document.getElementById('b') as HTMLInputElement).checked).toBe(false);
  });
  it('ARIA checkbox via aria-checked', async () => {
    const d = mount('<div role="checkbox" aria-checked="false">x</div>');
    d.addEventListener('click', () => d.setAttribute('aria-checked', d.getAttribute('aria-checked') === 'true' ? 'false' : 'true'));
    const r = await check(d);
    expect(r.ok).toBe(true);
    expect(d.getAttribute('aria-checked')).toBe('true');
    expect((await check(d)).method).toBe('noop');
  });
  it('toggle flips both ways', async () => {
    const c = mount<HTMLInputElement>('<input type="checkbox">');
    await toggle(c);
    expect(c.checked).toBe(true);
    await toggle(c);
    expect(c.checked).toBe(false);
  });
  it('toggle on missing target returns failure result', async () => {
    const r = await toggle('#nope');
    expect(r.ok).toBe(false);
  });
});
