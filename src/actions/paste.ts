import { isTarget } from '../core/args';
import { runAction } from '../core/engine';
import type { ActionSpec, BaseOptions, Ctx, SimuliteResult, Target } from '../types';
import { dispatchPaste, type ClipboardData } from '../utils/clipboard';
import { isEditable, isTextControl, selectAll } from '../utils/dom';
import { fire, focusEl } from '../utils/events';

export type PasteMethod = 'event' | 'insert' | 'cdp';
export interface PasteOptions extends BaseOptions<PasteMethod>, ClipboardData {
  /** Select everything first, so the paste replaces the content. */
  replace?: boolean;
}

function prepare(ctx: Ctx<PasteOptions>) {
  focusEl(ctx.el);
  if (ctx.opts.replace) selectAll(ctx.el, ctx.win);
}

/** What the browser would do for a plain-text paste. Text controls and editable elements only. */
function insertDefault(ctx: Ctx<PasteOptions>, text: string) {
  const { el, doc } = ctx;
  if (isTextControl(el)) {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    el.setRangeText(text, start, end, 'end');
    fire(el, 'input', { inputType: 'insertFromPaste', data: text });
    return;
  }
  if (isEditable(el) && typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, text)) return;
  throw new Error('cannot insert text here');
}

/**
 * Paste text, HTML or files. Rich editors (Lexical, ProseMirror, Draft) handle the `paste` event themselves,
 * so 'event' works for them, including multi-line text and files (e.g. chat apps that take images by paste).
 * 'insert' falls back to what a browser would do for plain text.
 */
export const pasteSpec: ActionSpec<PasteOptions> = {
  name: 'paste',
  methods: [
    {
      name: 'event',
      run: (ctx) => {
        prepare(ctx);
        const { text, html, files } = ctx.opts;
        if (!dispatchPaste(ctx.el, { text, html, files })) throw new Error('nothing handled the paste event');
      },
    },
    {
      name: 'insert',
      run: (ctx) => {
        prepare(ctx);
        const { text, html, files } = ctx.opts;
        let handled = false;
        try {
          handled = dispatchPaste(ctx.el, { text, html, files });
        } catch {
          /* no DataTransfer here: fall through to the default insert */
        }
        if (handled) return;
        if (!text) throw new Error('nothing handled the paste event, and there is no text to insert');
        insertDefault(ctx, text);
      },
    },
    {
      name: 'cdp',
      cdp: true,
      run: async (ctx) => {
        if (!ctx.opts.text) throw new Error('cdp paste needs text');
        prepare(ctx);
        await ctx.cdp!.insertText(ctx.opts.text);
      },
    },
  ],
};

export function paste(target: Target, data: string | ClipboardData, options?: PasteOptions): Promise<SimuliteResult>;
export function paste(options: PasteOptions & { target: Target }): Promise<SimuliteResult>;
export function paste(a: Target | PasteOptions, b?: string | ClipboardData, c?: PasteOptions): Promise<SimuliteResult> {
  const opts: PasteOptions = isTarget(a) ? { ...c, ...(typeof b === 'string' ? { text: b } : b), target: a } : a;
  return runAction(pasteSpec, opts);
}
