import { describe, expect, it } from 'vitest';
import simulite, { blur, fill, focus } from '../src';
import { mockCdp, mount, record } from './helpers';

const names = (log: { type: string }[]) => log.map((l) => l.type);

describe('focus', () => {
  it('native focuses input', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const r = await focus(i);
    expect(r.method).toBe('native');
    expect(document.activeElement).toBe(i);
  });
  it('textarea by selector', async () => {
    const t = mount<HTMLTextAreaElement>('<textarea id="t"></textarea>');
    expect((await focus('#t')).ok).toBe(true);
    expect(document.activeElement).toBe(t);
  });
  it('fires focus + focusin', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['focus', 'focusin']);
    await focus(i);
    expect(names(log)).toEqual(expect.arrayContaining(['focus', 'focusin']));
  });
  it('already focused → noop', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.focus();
    const r = await focus(i);
    expect(r).toMatchObject({ ok: true, method: 'noop' });
  });
  it('already focused but select requested → still acts', async () => {
    const i = mount<HTMLInputElement>('<input value="hello">');
    i.focus();
    const r = await focus(i, { select: true });
    expect(r.method).not.toBe('noop');
    expect([i.selectionStart, i.selectionEnd]).toEqual([0, 5]);
  });
  it('caret end / start / index', async () => {
    const i = mount<HTMLInputElement>('<input value="hello">');
    await focus(i, { caret: 'end' });
    expect([i.selectionStart, i.selectionEnd]).toEqual([5, 5]);
    await focus(i, { caret: 'start' });
    expect([i.selectionStart, i.selectionEnd]).toEqual([0, 0]);
    await focus(i, { caret: 2 });
    expect([i.selectionStart, i.selectionEnd]).toEqual([2, 2]);
    await focus(i, { caret: 99 });
    expect(i.selectionStart).toBe(5);
  });
  it('caret on email input does not throw', async () => {
    const i = mount<HTMLInputElement>('<input type="email" value="a@b.co">');
    const r = await focus(i, { caret: 'end' });
    expect(r.ok).toBe(true);
  });
  it('select + focus then fill keeps working', async () => {
    const i = mount<HTMLInputElement>('<input>');
    await focus(i);
    expect((await fill(i, 'x')).ok).toBe(true);
  });
  it('non-focusable div: every real method fails verify', async () => {
    const d = mount('<div>x</div>');
    const r = await focus(d);
    expect(r.ok).toBe(false);
    expect(r.attempts.filter((a) => a.error === 'verify failed').length).toBeGreaterThanOrEqual(3);
  });
  it('tabindex div is focusable', async () => {
    const d = mount('<div tabindex="-1">x</div>');
    expect((await focus(d)).method).toBe('native');
    expect(document.activeElement).toBe(d);
  });
  it('event method + verify override accepts listener-only focus', async () => {
    const d = mount('<div>x</div>');
    const log = record(d, ['focus', 'focusin']);
    const r = await focus(d, { method: 'event', strict: true, verify: () => true });
    expect(r.ok).toBe(true);
    expect(names(log)).toEqual(['focus', 'focusin']);
    expect(log[0].e.bubbles).toBe(false);
    expect(log[1].e.bubbles).toBe(true);
  });
  it('pointer focuses through mousedown', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['pointerdown', 'mousedown']);
    const r = await focus(i, { method: 'pointer', strict: true });
    expect(r.ok).toBe(true);
    expect(names(log)).toEqual(['pointerdown', 'mousedown']);
  });
  it('pointer blocked by mousedown preventDefault → verify fails, cascade continues', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.addEventListener('mousedown', (e) => e.preventDefault());
    const strict = await focus(i, { method: 'pointer', strict: true });
    expect(strict.ok).toBe(false);
    const loose = await focus(i, { method: 'pointer' });
    expect(loose.ok).toBe(true);
    expect(loose.method).toBe('native');
  });
  it('tab: Tab keydown on previous, focus, keyup on target', async () => {
    const a = mount<HTMLInputElement>('<input id="a">');
    const b = mount<HTMLInputElement>('<input id="b">');
    a.focus();
    const down = record(a, ['keydown']);
    const up = record(b, ['keyup']);
    const r = await focus(b, { method: 'tab', strict: true });
    expect(r.ok).toBe(true);
    expect(down[0].e.key).toBe('Tab');
    expect(up[0].e.key).toBe('Tab');
    expect(document.activeElement).toBe(b);
  });
  it('shadow DOM', async () => {
    const host = mount('<div id="host"></div>');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="in">';
    const r = await focus('#host >>> #in');
    expect(r.ok).toBe(true);
    expect(root.activeElement).toBe(root.getElementById('in'));
  });
  it('contenteditable caret end collapses selection', async () => {
    const d = mount('<div contenteditable="true" tabindex="0">hello</div>');
    await focus(d, { caret: 'end', verify: () => true });
    const sel = window.getSelection()!;
    expect(sel.rangeCount).toBe(1);
    expect(sel.isCollapsed).toBe(true);
  });
  it('contenteditable select covers contents', async () => {
    const d = mount('<div contenteditable="true" tabindex="0">hello</div>');
    await focus(d, { select: true, verify: () => true });
    expect(window.getSelection()!.toString()).toBe('hello');
  });
  it('disabled input fails actionability', async () => {
    const i = mount<HTMLInputElement>('<input disabled>');
    const r = await focus(i);
    expect(r.attempts[0].method).toBe('actionability');
  });
  it('cdp: trusted click, verify override', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const { calls, adapter } = mockCdp();
    const r = await focus(i, { method: 'cdp', strict: true, cdp: adapter, verify: () => true });
    expect(r.ok).toBe(true);
    expect(calls.map((c) => c[1].type)).toEqual(['mouseMoved', 'mousePressed', 'mouseReleased']);
  });
  it('default export has focus + blur', () => {
    expect(simulite.focus).toBe(focus);
    expect(simulite.blur).toBe(blur);
  });
});

describe('blur', () => {
  it('native blur', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.focus();
    const log = record(i, ['blur', 'focusout']);
    const r = await blur(i);
    expect(r.method).toBe('native');
    expect(document.activeElement).not.toBe(i);
    expect(names(log)).toEqual(expect.arrayContaining(['blur', 'focusout']));
  });
  it('not focused → noop', async () => {
    const i = mount<HTMLInputElement>('<input>');
    expect(await blur(i)).toMatchObject({ ok: true, method: 'noop' });
  });
  it('event method fires events but verify fails by default', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.focus();
    const log = record(i, ['blur', 'focusout']);
    const strict = await blur(i, { method: 'event', strict: true });
    expect(strict.ok).toBe(false);
    expect(names(log)).toEqual(['blur', 'focusout']);
    const accepted = await blur(i, { method: 'event', strict: true, verify: () => true });
    expect(accepted.ok).toBe(true);
  });
  it('tab: Tab keydown, blur, keyup on body', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.focus();
    const down = record(i, ['keydown']);
    const up = record(document.body, ['keyup']);
    const r = await blur(i, { method: 'tab', strict: true });
    expect(r.ok).toBe(true);
    expect(down[0].e.key).toBe('Tab');
    expect(up).toHaveLength(1);
  });
  it('shadow DOM', async () => {
    const host = mount('<div id="host"></div>');
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input id="in">';
    await focus('#host >>> #in');
    const r = await blur('#host >>> #in');
    expect(r.method).toBe('native');
    expect(root.activeElement).toBeNull();
  });
});
