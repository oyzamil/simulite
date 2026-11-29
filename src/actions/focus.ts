import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import type { ActionSpec, BaseOptions, Ctx, SimuliteResult, Target, Win } from '../types';
import { cdpPress } from '../utils/cdp';
import { isEditable, isTextControl } from '../utils/dom';
import { fire, keyInit } from '../utils/events';
import { pointerClick } from '../utils/sequences';
import { at } from './click';

export type FocusMethod = 'native' | 'pointer' | 'event' | 'tab' | 'cdp';
export interface FocusOptions extends BaseOptions<FocusMethod> {
  /** Select all text after focusing (inputs, textarea, contenteditable). */
  select?: boolean;
  /** Place the caret: 'start', 'end', or a character index. Ignored if `select` is true. */
  caret?: 'start' | 'end' | number;
  /** Default true. */
  preventScroll?: boolean;
}

export type BlurMethod = 'native' | 'event' | 'tab';
export type BlurOptions = BaseOptions<BlurMethod>;

/** Active element in the element's own root (document or shadow root). */
export function activeElementOf(el: Element): Element | null {
  const root = el.getRootNode() as Partial<Document | ShadowRoot>;
  return root.activeElement ?? el.ownerDocument.activeElement ?? null;
}

const isActive = (el: Element) => activeElementOf(el) === el;

function applySelection(el: Element, win: Win, o: FocusOptions): void {
  if (!o.select && o.caret === undefined) return;
  if (isTextControl(el)) {
    try {
      if (o.select) {
        el.select();
      } else {
        const len = el.value.length;
        const pos = o.caret === 'start' ? 0 : o.caret === 'end' ? len : Math.max(0, Math.min(len, o.caret as number));
        el.setSelectionRange(pos, pos);
      }
    } catch {
      /* e.g. type=email/number reject setSelectionRange */
    }
    return;
  }
  if (isEditable(el)) {
    const sel = win.getSelection?.();
    if (!sel) return;
    const r = el.ownerDocument.createRange();
    r.selectNodeContents(el);
    if (!o.select) r.collapse(o.caret === 'start');
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

function focusNative(ctx: Ctx<FocusOptions>): void {
  const h = ctx.el as HTMLElement;
  if (typeof h.focus !== 'function') throw new Error('element has no focus()');
  h.focus({ preventScroll: ctx.opts.preventScroll ?? true });
}

export const focusSpec: ActionSpec<FocusOptions> = {
  name: 'focus',
  // Already focused and no selection work requested → nothing to do.
  skipIf: (el, o) => isActive(el) && !o.select && o.caret === undefined,
  defaultVerify: (el) => isActive(el),
  methods: [
    {
      name: 'native',
      run: (ctx) => {
        focusNative(ctx);
        applySelection(ctx.el, ctx.win, ctx.opts);
      },
    },
    {
      // mousedown focuses, like a real click.
      name: 'pointer',
      run: (ctx) => {
        pointerClick(at(ctx));
        applySelection(ctx.el, ctx.win, ctx.opts);
      },
    },
    {
      // Listener-only. Does not move real focus, so pass `verify: () => true` to accept it.
      name: 'event',
      run: (ctx) => {
        fire(ctx.el, 'focus');
        fire(ctx.el, 'focusin');
        applySelection(ctx.el, ctx.win, ctx.opts);
      },
    },
    {
      name: 'tab',
      run: (ctx) => {
        const prev = activeElementOf(ctx.el) ?? ctx.doc.body;
        const k = keyInit('Tab', ctx.opts.modifiers);
        fire(prev, 'keydown', k);
        focusNative(ctx);
        fire(ctx.el, 'keyup', k);
        applySelection(ctx.el, ctx.win, ctx.opts);
      },
    },
    {
      name: 'cdp',
      cdp: true,
      run: async (ctx) => {
        await cdpPress(ctx, 'left', 1);
        applySelection(ctx.el, ctx.win, ctx.opts);
      },
    },
  ],
};

export const blurSpec: ActionSpec<BlurOptions> = {
  name: 'blur',
  skipIf: (el) => !isActive(el),
  defaultVerify: (el) => !isActive(el),
  methods: [
    {
      name: 'native',
      run: ({ el }) => {
        const h = el as HTMLElement;
        if (typeof h.blur !== 'function') throw new Error('element has no blur()');
        h.blur();
      },
    },
    {
      // Listener-only. Element stays active, so pass `verify: () => true` to accept it.
      name: 'event',
      run: ({ el }) => {
        fire(el, 'blur');
        fire(el, 'focusout');
      },
    },
    {
      name: 'tab',
      run: ({ el, opts, doc }) => {
        const k = keyInit('Tab', opts.modifiers);
        fire(el, 'keydown', k);
        (el as HTMLElement).blur();
        fire(doc.body, 'keyup', k);
      },
    },
  ],
};

export function focus(target: Target, options?: FocusOptions): Promise<SimuliteResult>;
export function focus(options: FocusOptions & { target: Target }): Promise<SimuliteResult>;
export function focus(a: Target | FocusOptions, b?: FocusOptions): Promise<SimuliteResult> {
  return runAction(focusSpec, normalize(a, b));
}

export function blur(target: Target, options?: BlurOptions): Promise<SimuliteResult>;
export function blur(options: BlurOptions & { target: Target }): Promise<SimuliteResult>;
export function blur(a: Target | BlurOptions, b?: BlurOptions): Promise<SimuliteResult> {
  return runAction(blurSpec, normalize(a, b));
}
