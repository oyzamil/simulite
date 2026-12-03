import { isTarget } from '../core/args';
import { runAction } from '../core/engine';
import { sleep } from '../core/sleep';
import type { ActionSpec, BaseOptions, Ctx, SimuliteResult, Target, Win } from '../types';
import { dispatchPaste } from '../utils/clipboard';
import { isEditable, isTextControl, selectAll } from '../utils/dom';
import { fire, focusEl, keyInit } from '../utils/events';

export type FillMethod =
  | 'native-setter'
  | 'typing'
  | 'exec-command'
  | 'beforeinput'
  | 'paste'
  | 'direct'
  | 'content-editable'
  | 'cdp';

export interface FillOptions extends BaseOptions<FillMethod> {
  value?: string | number;
  /** Ms between keystrokes for 'typing'. A number, or `[min, max]` for a random pause per key. Default 0. */
  delay?: number | [number, number];
  /**
   * Rich editors: what a newline in `value` becomes.
   * 'break' = line break (Shift+Enter). 'paragraph' = new paragraph (Enter). Default 'break'.
   */
  newline?: 'break' | 'paragraph';
}

const val = (o: FillOptions) => String(o.value ?? '');
const strip = (s: string) => s.replace(/[\s\u200b]+/g, '');

const pause = (o: FillOptions) => {
  const d = o.delay;
  if (!d) return Promise.resolve();
  const ms = typeof d === 'number' ? d : d[0] + Math.floor(Math.random() * (Math.max(d[0], d[1]) - d[0] + 1));
  return ms > 0 ? sleep(ms, o.signal) : Promise.resolve();
};

/** Bypass framework value trackers (React etc.) by calling the prototype setter. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string, win: Win): void {
  const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

function inputEvent(el: Element, type: 'input' | 'beforeinput', inputType: string, data: string | null): boolean {
  return fire(el, type, { inputType, data });
}

function readValue(el: Element): string {
  if (isTextControl(el) || el.tagName === 'SELECT') return (el as HTMLInputElement).value;
  return el.textContent ?? '';
}

const textOrEditable = (el: Element) => isTextControl(el) || isEditable(el);
const wants = (o: FillOptions, m: FillMethod) => (Array.isArray(o.method) ? o.method : o.method ? [o.method] : []).includes(m);

/** Per-character typing into a plain input / textarea. */
async function typeIntoControl(ctx: Ctx<FillOptions>): Promise<void> {
  const { el, opts, win } = ctx;
  const input = el as HTMLInputElement;
  const v = val(opts);
  focusEl(el);
  if (input.value !== '') {
    setNativeValue(input, '', win);
    inputEvent(el, 'input', 'deleteContentBackward', null);
  }
  for (const ch of v) {
    const k = keyInit(ch, opts.modifiers);
    fire(el, 'keydown', k);
    fire(el, 'keypress', k);
    const max = input.maxLength;
    if (inputEvent(el, 'beforeinput', 'insertText', ch) && !(max >= 0 && input.value.length >= max)) {
      setNativeValue(input, input.value + ch, win);
      inputEvent(el, 'input', 'insertText', ch);
    }
    fire(el, 'keyup', k);
    await pause(opts);
  }
  fire(el, 'change');
}

/**
 * Rich-text editors (WhatsApp, Slack, Notion-like) own their DOM. Raw edits are ignored or overwritten.
 * Two ways in that they do accept:
 * - 'exec': `document.execCommand`. The browser fires real beforeinput/input; the editor handles them.
 * - 'beforeinput': dispatch the `beforeinput` event ourselves. Editors like Lexical handle it and
 *   preventDefault. If nobody handles it nothing changed, so we throw and the cascade moves on.
 * Newlines go through line break / paragraph, not through the text.
 */
async function richInsert(ctx: Ctx<FillOptions>, value: string, mode: 'exec' | 'beforeinput', perChar: boolean): Promise<void> {
  const { el, doc, win, opts } = ctx;
  const exec = (cmd: string, v?: string): boolean => typeof doc.execCommand === 'function' && doc.execCommand(cmd, false, v);
  const hasText = () => strip(el.textContent ?? '') !== '';
  const lineKind = opts.newline === 'paragraph' ? 'insertParagraph' : 'insertLineBreak';

  focusEl(el);
  selectAll(el, win);
  if (value === '') {
    if (mode === 'exec') exec('delete');
    else fire(el, 'beforeinput', { inputType: 'deleteContentBackward', data: null });
    return;
  }
  if (mode === 'beforeinput' && hasText()) fire(el, 'beforeinput', { inputType: 'deleteContentBackward', data: null });

  const insert = (t: string) => (mode === 'exec' ? exec('insertText', t) : !fire(el, 'beforeinput', { inputType: 'insertText', data: t }));
  const newline = () => (mode === 'exec' ? exec(lineKind) : !fire(el, 'beforeinput', { inputType: lineKind, data: null }));
  const refused = mode === 'exec' ? 'execCommand refused' : 'editor ignored beforeinput';

  const lines = value.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (i > 0) {
      if (perChar) fire(el, 'keydown', keyInit('Enter', { shift: opts.newline !== 'paragraph' }));
      if (!newline()) throw new Error(refused);
      if (perChar) {
        fire(el, 'keyup', keyInit('Enter', { shift: opts.newline !== 'paragraph' }));
        await pause(opts);
      }
    }
    const line = lines[i]!;
    const chunks = perChar ? [...line] : line ? [line] : [];
    for (const chunk of chunks) {
      if (perChar) {
        const k = keyInit(chunk, opts.modifiers);
        if (!fire(el, 'keydown', k)) continue; // key cancelled, like a real page would
        if (!insert(chunk)) throw new Error(refused);
        fire(el, 'keyup', k);
        await pause(opts);
      } else if (!insert(chunk)) throw new Error(refused);
    }
  }
}

export const fillSpec: ActionSpec<FillOptions> = {
  name: 'fill',
  // Rich editors may split text into paragraphs, so whitespace is ignored there. Inputs compare exactly.
  defaultVerify: (el, o) => (isEditable(el) ? strip(readValue(el)) === strip(val(o)) : readValue(el) === val(o)),
  methods: [
    {
      name: 'native-setter',
      supports: isTextControl,
      run: ({ el, opts, win }) => {
        const v = val(opts);
        focusEl(el);
        setNativeValue(el as HTMLInputElement, v, win);
        inputEvent(el, 'input', 'insertText', v);
        fire(el, 'change');
      },
    },
    {
      // Inputs: always available. Rich editors: only when asked for or when `delay` is set, because it is slow.
      name: 'typing',
      supports: (el, o) => isTextControl(el) || (isEditable(el) && (o.delay !== undefined || wants(o, 'typing'))),
      run: (ctx) =>
        isTextControl(ctx.el)
          ? typeIntoControl(ctx)
          : richInsert(ctx, val(ctx.opts), typeof ctx.doc.execCommand === 'function' ? 'exec' : 'beforeinput', true),
    },
    {
      name: 'exec-command',
      supports: textOrEditable,
      run: async (ctx) => {
        const { el, opts, doc, win } = ctx;
        if (isEditable(el) && !isTextControl(el)) return richInsert(ctx, val(opts), 'exec', false);
        const v = val(opts);
        focusEl(el);
        selectAll(el, win);
        if (typeof doc.execCommand !== 'function') throw new Error('execCommand unavailable');
        const ok = v === '' ? doc.execCommand('delete') : doc.execCommand('insertText', false, v);
        if (!ok) throw new Error('execCommand refused');
      },
    },
    {
      name: 'beforeinput',
      supports: isEditable,
      run: (ctx) => richInsert(ctx, val(ctx.opts), 'beforeinput', false),
    },
    {
      name: 'paste',
      supports: isEditable,
      run: ({ el, opts, win }) => {
        const v = val(opts);
        if (v === '') throw new Error('nothing to paste');
        focusEl(el);
        selectAll(el, win);
        if (!dispatchPaste(el, { text: v })) throw new Error('nothing handled the paste event');
      },
    },
    {
      name: 'direct',
      supports: isTextControl,
      run: ({ el, opts }) => {
        (el as HTMLInputElement).value = val(opts);
        inputEvent(el, 'input', 'insertText', val(opts));
        fire(el, 'change');
      },
    },
    {
      name: 'content-editable',
      supports: isEditable,
      run: ({ el, opts }) => {
        const v = val(opts);
        focusEl(el);
        inputEvent(el, 'beforeinput', 'insertText', v);
        el.textContent = v;
        inputEvent(el, 'input', 'insertText', v);
      },
    },
    {
      name: 'cdp',
      cdp: true,
      supports: textOrEditable,
      run: async ({ el, opts, cdp, win }) => {
        focusEl(el);
        selectAll(el, win);
        await cdp!.insertText(val(opts));
      },
    },
  ],
};

export function fill(target: Target, value: string | number, options?: FillOptions): Promise<SimuliteResult>;
export function fill(options: FillOptions & { target: Target }): Promise<SimuliteResult>;
export function fill(a: Target | FillOptions, b?: string | number, c?: FillOptions): Promise<SimuliteResult> {
  const opts: FillOptions = isTarget(a) ? { ...c, target: a, value: b } : a;
  return runAction(fillSpec, opts);
}

export function clear(target: Target, options?: FillOptions): Promise<SimuliteResult>;
export function clear(options: FillOptions & { target: Target }): Promise<SimuliteResult>;
export function clear(a: Target | FillOptions, b?: FillOptions): Promise<SimuliteResult> {
  const opts: FillOptions = isTarget(a) ? { ...b, target: a } : a;
  return runAction(fillSpec, { ...opts, value: '' });
}
