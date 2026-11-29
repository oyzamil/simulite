import { describe, expect, it } from 'vitest';
import { click } from '../src';
import { mockCdp, mount, record, stubRect } from './helpers';

const names = (log: { type: string }[]) => log.map((l) => l.type);

describe('click methods', () => {
  it('native', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['click']);
    await click(b, { method: 'native', strict: true });
    expect(log).toHaveLength(1);
  });

  it('pointer fires full ordered sequence', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
    await click(b, { method: 'pointer', strict: true });
    expect(names(log)).toEqual(['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  });

  it('pointer focuses the element', async () => {
    const b = mount('<button>x</button>');
    await click(b, { method: 'pointer', strict: true });
    expect(document.activeElement).toBe(b);
  });

  it('mouse has no pointer events', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['pointerdown', 'mousedown', 'mouseup', 'click']);
    await click(b, { method: 'mouse', strict: true });
    expect(names(log)).toEqual(['mousedown', 'mouseup', 'click']);
  });

  it('event fires only click', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['mousedown', 'click']);
    await click(b, { method: 'event', strict: true });
    expect(names(log)).toEqual(['click']);
  });

  it('touch fires touch then compat mouse events', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['touchstart', 'touchend', 'mousedown', 'mouseup', 'click']);
    await click(b, { method: 'touch', strict: true });
    expect(names(log)).toEqual(['touchstart', 'touchend', 'mousedown', 'mouseup', 'click']);
  });

  it('keyboard fires Enter then click', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['keydown', 'keyup', 'click']);
    await click(b, { method: 'keyboard', strict: true });
    expect(names(log)).toEqual(['keydown', 'keyup', 'click']);
    expect(log[0].e.key).toBe('Enter');
  });

  it('keyboard: preventDefault on keydown suppresses click', async () => {
    const b = mount('<button>x</button>');
    b.addEventListener('keydown', (e) => e.preventDefault());
    const log = record(b, ['click']);
    await click(b, { method: 'keyboard', strict: true });
    expect(log).toHaveLength(0);
  });

  it('semantic: label click activates control', async () => {
    const wrap = mount('<div><label for="i"><span id="s">t</span></label><input id="i" type="checkbox"></div>');
    const input = document.getElementById('i') as HTMLInputElement;
    await click('#s', { method: 'semantic', strict: true });
    expect(input.checked).toBe(true);
  });

  it('semantic: skipped when nothing semantic', async () => {
    const b = mount('<div>x</div>');
    const r = await click(b, { method: 'semantic', strict: true });
    expect(r.ok).toBe(false);
    expect(r.attempts[0]).toMatchObject({ skipped: true });
  });

  it('semantic: submit button submits form', async () => {
    const f = mount<HTMLFormElement>('<form><button type="submit">go</button></form>');
    let submitted = false;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      submitted = true;
    });
    await click('button', { method: 'semantic', strict: true });
    expect(submitted).toBe(true);
  });

  it('semantic: summary toggles details', async () => {
    const d = mount<HTMLDetailsElement>('<details><summary>s</summary>c</details>');
    await click('summary', { method: 'semantic', strict: true });
    expect(d.open).toBe(true);
  });

  it('coordinates use element center, position overrides', async () => {
    const b = mount('<button>x</button>');
    stubRect(b, { left: 10, top: 20, width: 100, height: 40 });
    const log = record(b, ['click']);
    await click(b, { method: 'event', strict: true, layout: true });
    expect([log[0].e.clientX, log[0].e.clientY]).toEqual([60, 40]);
    await click(b, { method: 'event', strict: true, layout: true, position: { x: 5, y: 5 } });
    expect([log[1].e.clientX, log[1].e.clientY]).toEqual([15, 25]);
  });

  it('modifiers pass through', async () => {
    const b = mount('<button>x</button>');
    const log = record(b, ['click']);
    await click(b, { method: 'event', strict: true, modifiers: { ctrl: true, shift: true } });
    expect(log[0].e.ctrlKey).toBe(true);
    expect(log[0].e.shiftKey).toBe(true);
    expect(log[0].e.altKey).toBe(false);
  });

  it('topmost hits whatever is at the point', async () => {
    const wrap = mount('<div><button id="under">u</button><div id="over">o</div></div>');
    const under = document.getElementById('under')!;
    const over = document.getElementById('over')!;
    stubRect(under, { left: 0, top: 0, width: 50, height: 50 });
    stubRect(over, { left: 0, top: 0, width: 50, height: 50 });
    (document as any).elementFromPoint = () => over;
    const overLog = record(over, ['click']);
    const underLog = record(under, ['click']);
    const r = await click(under, { method: 'topmost', strict: true, layout: true, scrollIntoView: false });
    delete (document as any).elementFromPoint;
    expect(r.ok).toBe(true);
    expect(overLog).toHaveLength(1);
    expect(underLog).toHaveLength(0);
  });

  it('topmost fails cleanly when nothing at point', async () => {
    const b = mount('<button>x</button>');
    stubRect(b, { left: 0, top: 0, width: 10, height: 10 });
    (document as any).elementFromPoint = () => null;
    const r = await click(b, { method: 'topmost', strict: true, layout: true, scrollIntoView: false });
    delete (document as any).elementFromPoint;
    expect(r.ok).toBe(false);
    expect(r.attempts[0].error).toBe('no element at point');
  });

  it('shadow piercing selector', async () => {
    const host = mount('<div id="host"></div>');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<button id="in">x</button>';
    const inner = root.getElementById('in')!;
    const log = record(inner, ['click']);
    const r = await click('#host >>> #in', { method: 'native', strict: true });
    expect(r.ok).toBe(true);
    expect(log).toHaveLength(1);
  });

  it('cdp: sends move, press, release at element center', async () => {
    const b = mount('<button>x</button>');
    stubRect(b, { left: 0, top: 0, width: 20, height: 10 });
    const { calls, adapter } = mockCdp();
    const r = await click(b, { method: 'cdp', strict: true, cdp: adapter, layout: true, scrollIntoView: false });
    expect(r.ok).toBe(true);
    expect(calls.map((c) => c[1].type)).toEqual(['mouseMoved', 'mousePressed', 'mouseReleased']);
    expect(calls[1][1]).toMatchObject({ x: 10, y: 5, button: 'left', clickCount: 1 });
  });

  it('cdp is last fallback when adapter present', async () => {
    const b = mount('<button>x</button>');
    stubRect(b, { left: 0, top: 0, width: 20, height: 10 });
    const { calls, adapter } = mockCdp();
    const r = await click(b, { cdp: adapter, layout: true, scrollIntoView: false, verify: () => calls.length > 0 });
    expect(r.method).toBe('cdp');
    expect(calls.length).toBe(3);
  });
});
