import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import simulite, { clear, fill, paste, press } from '../src';
import { keyInfo, parseCombo } from '../src/utils/keys';
import { SimuliteError } from '../src';
import { mockCdp, mount, record } from './helpers';

class FakeDT {
  d: Record<string, string> = {};
  files: File[] = [];
  items = { add: (f: File) => void this.files.push(f) };
  setData(t: string, v: string) {
    this.d[t] = v;
  }
  getData(t: string) {
    return this.d[t] ?? '';
  }
}
(globalThis as any).DataTransfer = FakeDT;
(globalThis as any).ClipboardEvent = class extends Event {
  clipboardData: any;
  constructor(type: string, init: any = {}) {
    super(type, init);
    this.clipboardData = init.clipboardData;
  }
};

interface Behaviour {
  /** Editor handles `beforeinput` itself (Lexical-style). */
  beforeinput?: boolean;
  /** Editor handles `paste` itself. */
  paste?: boolean;
  /** document.execCommand works and feeds the editor. */
  exec?: boolean;
}

/** Stand-in for a rich editor that owns its DOM and renders one <p> per paragraph. */
function editor(b: Behaviour = {}) {
  const ed = mount<HTMLElement>('<div id="ed" contenteditable="true" tabindex="0"></div>');
  const st = { paras: [''], ops: [] as string[], pasted: [] as { text: string; html: string; files: string[] }[] };
  const render = () => {
    ed.innerHTML = st.paras.map((p) => `<p>${p || '<br>'}</p>`).join('');
  };
  render();
  const apply = (type: string, data?: string | null) => {
    st.ops.push(type);
    if (type === 'insertText') st.paras[st.paras.length - 1] += data;
    else if (type === 'insertLineBreak' || type === 'insertParagraph') st.paras.push('');
    else if (type === 'deleteContentBackward' || type === 'delete') st.paras = [''];
    render();
  };
  if (b.beforeinput) {
    ed.addEventListener('beforeinput', (e: any) => {
      e.preventDefault();
      apply(e.inputType, e.data);
    });
  }
  if (b.paste) {
    ed.addEventListener('paste', (e: any) => {
      e.preventDefault();
      const dt = e.clipboardData as FakeDT;
      st.ops.push('paste');
      st.pasted.push({ text: dt.getData('text/plain'), html: dt.getData('text/html'), files: dt.files.map((f) => f.name) });
      if (dt.getData('text/plain')) {
        st.paras = dt.getData('text/plain').split('\n');
        render();
      }
    });
  }
  if (b.exec) {
    (document as any).execCommand = vi.fn((cmd: string, _ui: boolean, v?: string) => {
      if (cmd === 'insertText') apply('insertText', v);
      else if (cmd === 'insertLineBreak' || cmd === 'insertParagraph') apply(cmd);
      else if (cmd === 'delete') apply('delete');
      else return false;
      return true;
    });
  }
  return { ed, st };
}

const names = (log: { type: string }[]) => log.map((l) => l.type);

beforeEach(() => {
  delete (document as any).execCommand;
});
afterEach(() => {
  delete (document as any).execCommand;
});

describe('keys', () => {
  it('keyInfo names, aliases, case', () => {
    expect(keyInfo('enter')).toEqual({ key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(keyInfo('Esc').key).toBe('Escape');
    expect(keyInfo('space')).toEqual({ key: ' ', code: 'Space', keyCode: 32 });
    expect(keyInfo('down').key).toBe('ArrowDown');
    expect(keyInfo('F5')).toEqual({ key: 'F5', code: 'F5', keyCode: 116 });
  });
  it('keyInfo single characters', () => {
    expect(keyInfo('a')).toEqual({ key: 'a', code: 'KeyA', keyCode: 65 });
    expect(keyInfo('A')).toEqual({ key: 'A', code: 'KeyA', keyCode: 65 });
    expect(keyInfo('7')).toEqual({ key: '7', code: 'Digit7', keyCode: 55 });
    expect(keyInfo('.').code).toBe('');
  });
  it('parseCombo', () => {
    expect(parseCombo('Enter')).toEqual({ key: 'Enter', modifiers: {} });
    expect(parseCombo('Ctrl+Shift+A')).toEqual({ key: 'A', modifiers: { ctrl: true, shift: true } });
    expect(parseCombo('cmd+k')).toEqual({ key: 'k', modifiers: { meta: true } });
    expect(parseCombo('Ctrl++')).toEqual({ key: '+', modifiers: { ctrl: true } });
    expect(parseCombo('+')).toEqual({ key: '+', modifiers: {} });
    expect(() => parseCombo('Hyper+x')).toThrow('Unknown modifier');
  });
});

describe('fill: rich editors', () => {
  it('exec-command: text goes through execCommand, one call per line', async () => {
    const { ed, st } = editor({ exec: true });
    const r = await fill(ed, 'hello', { method: 'exec-command', strict: true });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['hello']);
    expect(ed.textContent).toBe('hello');
  });

  it('exec-command: newline → line break by default, paragraph on request', async () => {
    const a = editor({ exec: true });
    await fill(a.ed, 'a\nb', { method: 'exec-command', strict: true });
    expect(a.st.paras).toEqual(['a', 'b']);
    expect(a.st.ops).toContain('insertLineBreak');
    const b = editor({ exec: true });
    await fill(b.ed, 'a\nb', { method: 'exec-command', strict: true, newline: 'paragraph' });
    expect(b.st.ops).toContain('insertParagraph');
    expect(b.st.ops).not.toContain('insertLineBreak');
  });

  it('exec-command refused → clear failure', async () => {
    const { ed } = editor();
    (document as any).execCommand = () => false;
    const r = await fill(ed, 'x', { method: 'exec-command', strict: true });
    expect(r.ok).toBe(false);
    expect(r.attempts[0]!.error).toBe('execCommand refused');
  });

  it('beforeinput: Lexical-style editor handles the event itself', async () => {
    const { ed, st } = editor({ beforeinput: true });
    const r = await fill(ed, 'hello', { method: 'beforeinput', strict: true });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['hello']);
  });

  it('beforeinput: replaces what was there, handles multi-line', async () => {
    const { ed, st } = editor({ beforeinput: true });
    st.paras = ['old', 'stuff'];
    ed.innerHTML = '<p>old</p><p>stuff</p>';
    await fill(ed, 'a\nb\nc', { method: 'beforeinput', strict: true });
    expect(st.paras).toEqual(['a', 'b', 'c']);
    expect(st.ops[0]).toBe('deleteContentBackward');
  });

  it('beforeinput: editor that ignores the event → fails, nothing claimed', async () => {
    const { ed } = editor();
    const r = await fill(ed, 'x', { method: 'beforeinput', strict: true });
    expect(r.ok).toBe(false);
    expect(r.attempts[0]!.error).toBe('editor ignored beforeinput');
  });

  it('paste method: text, multi-line', async () => {
    const { ed, st } = editor({ paste: true });
    const r = await fill(ed, 'l1\nl2', { method: 'paste', strict: true });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['l1', 'l2']);
  });

  it('paste method: unhandled paste fails', async () => {
    const { ed } = editor();
    const r = await fill(ed, 'x', { method: 'paste', strict: true });
    expect(r.attempts[0]!.error).toBe('nothing handled the paste event');
  });

  it('default cascade on an editor that only handles beforeinput → beforeinput', async () => {
    const { ed } = editor({ beforeinput: true });
    const r = await fill(ed, 'hi');
    expect(r.method).toBe('beforeinput');
    expect(r.attempts.find((a) => a.method === 'exec-command')!.ok).toBe(false);
  });

  it('default cascade on an editor that only handles paste → paste', async () => {
    const { ed } = editor({ paste: true });
    const r = await fill(ed, 'hi');
    expect(r.method).toBe('paste');
  });

  it('default cascade with execCommand → exec-command first', async () => {
    const { ed } = editor({ exec: true, beforeinput: true });
    expect((await fill(ed, 'hi')).method).toBe('exec-command');
  });

  it('multi-line verify ignores paragraph whitespace', async () => {
    const { ed } = editor({ beforeinput: true });
    expect((await fill(ed, 'one\ntwo')).ok).toBe(true);
    expect(ed.textContent).toBe('onetwo');
  });

  it('clear empties a rich editor', async () => {
    const { ed, st } = editor({ exec: true });
    st.paras = ['text'];
    const r = await clear(ed, { method: 'exec-command', strict: true });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['']);
  });

  it('plain contenteditable still ends on content-editable, never claims earlier methods', async () => {
    const d = mount('<div contenteditable="true">x</div>');
    const r = await fill(d, 'edit');
    expect(r.method).toBe('content-editable');
  });
});

describe('fill: typing into rich editors', () => {
  it('char by char through execCommand, with keydown/keyup, takes time', async () => {
    const { ed, st } = editor({ exec: true });
    const log = record(ed, ['keydown', 'keyup']);
    const t = Date.now();
    const r = await fill(ed, 'abc', { method: 'typing', strict: true, delay: 15 });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['abc']);
    expect(st.ops.filter((o) => o === 'insertText')).toHaveLength(3);
    expect(names(log)).toEqual(['keydown', 'keyup', 'keydown', 'keyup', 'keydown', 'keyup']);
    expect(Date.now() - t).toBeGreaterThanOrEqual(40);
  });

  it('random delay range', async () => {
    const { ed } = editor({ exec: true });
    const t = Date.now();
    await fill(ed, 'abcd', { method: 'typing', strict: true, delay: [10, 20] });
    const took = Date.now() - t;
    expect(took).toBeGreaterThanOrEqual(38);
    expect(took).toBeLessThan(400);
  });

  it('no execCommand → types through beforeinput', async () => {
    const { ed, st } = editor({ beforeinput: true });
    const r = await fill(ed, 'abc', { method: 'typing', strict: true });
    expect(r.ok).toBe(true);
    expect(st.paras).toEqual(['abc']);
  });

  it('newlines become breaks while typing', async () => {
    const { ed, st } = editor({ exec: true });
    await fill(ed, 'a\nb', { method: 'typing', strict: true });
    expect(st.paras).toEqual(['a', 'b']);
  });

  it('keydown cancelled → that key is skipped, like a real page', async () => {
    const { ed, st } = editor({ exec: true });
    ed.addEventListener('keydown', (e) => e.key === 'b' && e.preventDefault());
    await fill(ed, 'abc', { method: 'typing', strict: true, verify: () => true });
    expect(st.paras).toEqual(['ac']);
  });

  it('typing is not in the default cascade for editors unless delay is set', async () => {
    const { ed } = editor({ paste: true });
    const r = await fill(ed, 'x');
    expect(r.attempts.find((a) => a.method === 'typing')).toMatchObject({ skipped: true });
    const d = editor({ exec: true });
    expect((await fill(d.ed, 'x', { delay: 1 })).method).toBe('typing');
  });
});

describe('paste action', () => {
  it('event: multi-line text into a rich editor', async () => {
    const { ed, st } = editor({ paste: true });
    const r = await paste(ed, 'a\nb');
    expect(r.ok).toBe(true);
    expect(r.method).toBe('event');
    expect(st.paras).toEqual(['a', 'b']);
  });

  it('files and html travel in the clipboard', async () => {
    const { ed, st } = editor({ paste: true });
    const file = new File(['x'], 'pic.png', { type: 'image/png' });
    await paste(ed, { files: [file], html: '<b>hi</b>' });
    expect(st.pasted[0]).toEqual({ text: '', html: '<b>hi</b>', files: ['pic.png'] });
  });

  it('object form + options', async () => {
    const { ed, st } = editor({ paste: true });
    await paste({ target: ed, text: 'obj', method: 'event', strict: true });
    expect(st.pasted[0]!.text).toBe('obj');
  });

  it('event: nobody handles it → fails', async () => {
    const { ed } = editor();
    const r = await paste(ed, 'x', { method: 'event', strict: true });
    expect(r.ok).toBe(false);
    expect(r.attempts[0]!.error).toBe('nothing handled the paste event');
  });

  it('insert: into an input at the selection, like a browser', async () => {
    const i = mount<HTMLInputElement>('<input value="hello">');
    const log = record(i, ['input']);
    i.setSelectionRange(1, 3);
    const r = await paste(i, 'XY', { method: 'insert', strict: true });
    expect(r.ok).toBe(true);
    expect(i.value).toBe('hXYlo');
    expect(log[0]!.e.inputType).toBe('insertFromPaste');
  });

  it('insert: default cascade falls back from event to insert', async () => {
    const i = mount<HTMLTextAreaElement>('<textarea></textarea>');
    const r = await paste(i, 'abc');
    expect(r.method).toBe('insert');
    expect(i.value).toBe('abc');
  });

  it('insert: a handler that takes it wins, no double insert', async () => {
    const { ed, st } = editor({ paste: true });
    await paste(ed, 'once', { method: 'insert', strict: true });
    expect(st.paras).toEqual(['once']);
  });

  it('insert: files only and no handler → clear error', async () => {
    const { ed } = editor();
    const r = await paste(ed, { files: [new File(['x'], 'a.png')] }, { method: 'insert', strict: true });
    expect(r.attempts[0]!.error).toMatch(/no text to insert/);
  });

  it('replace: selects everything first', async () => {
    const { ed } = editor();
    ed.textContent = 'old text';
    let selected = '';
    ed.addEventListener('paste', (e) => {
      e.preventDefault();
      selected = window.getSelection()!.toString();
    });
    await paste(ed, 'new', { replace: true });
    expect(selected).toBe('old text');
  });

  it('cdp: insertText', async () => {
    const { ed } = editor();
    const { calls, adapter } = mockCdp();
    const r = await paste(ed, 'trusted', { method: 'cdp', strict: true, cdp: adapter });
    expect(r.ok).toBe(true);
    expect(calls).toEqual([['text', 'trusted']]);
  });
});

describe('press action', () => {
  it('Enter: keydown, keypress, keyup in order, focuses first', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['keydown', 'keypress', 'keyup']);
    const r = await press(i, 'Enter');
    expect(r.ok).toBe(true);
    expect(names(log)).toEqual(['keydown', 'keypress', 'keyup']);
    expect(log[0]!.e).toMatchObject({ key: 'Enter', code: 'Enter', keyCode: 13 });
    expect(document.activeElement).toBe(i);
  });

  it('printable key gets keypress, Escape does not', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['keypress']);
    await press(i, 'a');
    await press(i, 'Escape');
    expect(log).toHaveLength(1);
  });

  it('combo sets modifiers; Ctrl+A is not a character', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['keydown', 'keypress']);
    await press(i, 'Ctrl+Shift+a');
    expect(names(log)).toEqual(['keydown']);
    expect(log[0]!.e).toMatchObject({ ctrlKey: true, shiftKey: true, altKey: false, key: 'a' });
  });

  it('options.modifiers merge with the combo', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const log = record(i, ['keydown']);
    await press(i, 'Enter', { modifiers: { shift: true } });
    expect(log[0]!.e.shiftKey).toBe(true);
  });

  it('keydown cancelled → no keypress, keyup still fires', async () => {
    const i = mount<HTMLInputElement>('<input>');
    i.addEventListener('keydown', (e) => e.preventDefault());
    const log = record(i, ['keypress', 'keyup']);
    await press(i, 'Enter');
    expect(names(log)).toEqual(['keyup']);
  });

  it('duration holds the key', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const t: Record<string, number> = {};
    i.addEventListener('keydown', () => (t.down = performance.now()));
    i.addEventListener('keyup', () => (t.up = performance.now()));
    await press(i, 'a', { duration: 50 });
    expect(t.up! - t.down!).toBeGreaterThanOrEqual(45);
  });

  it('focus:false leaves focus alone', async () => {
    const i = mount<HTMLInputElement>('<input>');
    await press(i, 'a', { focus: false });
    expect(document.activeElement).not.toBe(i);
  });

  it('sends a chat box on Enter (app listens to keydown)', async () => {
    const { ed } = editor();
    let sent = 0;
    ed.addEventListener('keydown', (e) => e.key === 'Enter' && !e.shiftKey && sent++);
    await press(ed, 'Enter');
    await press(ed, 'Shift+Enter');
    expect(sent).toBe(1);
  });

  it('object form; missing key rejects', async () => {
    const i = mount<HTMLInputElement>('<input>');
    expect((await press({ target: i, key: 'Tab' })).ok).toBe(true);
    expect(() => press(i, '')).toThrow(SimuliteError);
  });

  it('bad combo is a failed attempt, not a crash', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const r = await press(i, 'Hyper+x');
    expect(r.ok).toBe(false);
    expect(r.attempts[0]!.error).toContain('Unknown modifier');
  });

  it('cdp: keyDown with text for Enter, keyUp after, modifier bitmask', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const sent: any[] = [];
    const adapter = { mouse: async () => {}, insertText: async () => {}, key: async (e: any) => void sent.push(e) };
    const r = await press(i, 'Ctrl+Shift+Enter', { method: 'cdp', strict: true, cdp: adapter });
    expect(r.ok).toBe(true);
    expect(sent.map((e) => e.type)).toEqual(['keyDown', 'keyUp']);
    expect(sent[0]).toMatchObject({ key: 'Enter', text: '\r', windowsVirtualKeyCode: 13, modifiers: 2 | 8 });
    const sent2: any[] = [];
    await press(i, 'x', { method: 'cdp', strict: true, cdp: { ...adapter, key: async (e: any) => void sent2.push(e) } });
    expect(sent2[0]).toMatchObject({ key: 'x', text: 'x', code: 'KeyX' });
  });

  it('cdp: adapter without key() fails clearly', async () => {
    const i = mount<HTMLInputElement>('<input>');
    const { adapter } = mockCdp();
    const r = await press(i, 'Enter', { method: 'cdp', strict: true, cdp: adapter });
    expect(r.attempts[0]!.error).toMatch(/adapter has no key\(\)/);
  });
});

describe('exports', () => {
  it('press and paste are on the default object and named', () => {
    expect(typeof simulite.press).toBe('function');
    expect(simulite.paste).toBe(paste);
    expect(simulite.press).toBe(press);
  });
});
