import { isTarget } from '../core/args';
import { runAction } from '../core/engine';
import { sleep } from '../core/sleep';
import type { ActionSpec, BaseOptions, SimuliteResult, Target, Win } from '../types';
import { fire, focusEl, keyInit } from '../utils/events';
import { isEditable, isTextControl } from '../utils/dom';

export type FillMethod = 'native-setter' | 'typing' | 'exec-command' | 'direct' | 'content-editable' | 'cdp';
export interface FillOptions extends BaseOptions<FillMethod> {
  value?: string | number;
  /** Ms between keystrokes for 'typing'. Default 0. */
  delay?: number;
}

const val = (o: FillOptions) => String(o.value ?? '');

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

function selectAll(el: Element, win: Win): void {
  if (isTextControl(el)) {
    el.select?.();
    return;
  }
  const sel = win.getSelection?.();
  if (sel && el.ownerDocument.createRange) {
    const r = el.ownerDocument.createRange();
    r.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

const textOrEditable = (el: Element) => isTextControl(el) || isEditable(el);

export const fillSpec: ActionSpec<FillOptions> = {
  name: 'fill',
  defaultVerify: (el, o) => readValue(el) === val(o),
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
      name: 'typing',
      supports: isTextControl,
      run: async ({ el, opts, win }) => {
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
          if (opts.delay) await sleep(opts.delay, opts.signal);
        }
        fire(el, 'change');
      },
    },
    {
      name: 'exec-command',
      supports: textOrEditable,
      run: ({ el, opts, doc, win }) => {
        const v = val(opts);
        focusEl(el);
        selectAll(el, win);
        const exec = (doc as Document).execCommand;
        if (typeof exec !== 'function') throw new Error('execCommand unavailable');
        const ok = v === '' ? doc.execCommand('delete') : doc.execCommand('insertText', false, v);
        if (!ok) throw new Error('execCommand refused');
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
