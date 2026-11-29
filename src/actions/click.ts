import { isTarget, normalize } from '../core/args';
import { runAction } from '../core/engine';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpPress } from '../utils/cdp';
import { fire, keyInit, mouseInit } from '../utils/events';
import { clickEvent, keyPress, mouseClick, pointerClick, touchTap, type At } from '../utils/sequences';
import { focusEl } from '../utils/events';

export type ClickMethod =
  | 'native'
  | 'pointer'
  | 'mouse'
  | 'event'
  | 'topmost'
  | 'touch'
  | 'keyboard'
  | 'semantic'
  | 'cdp';

export type ClickOptions = BaseOptions<ClickMethod>;

export const at = (ctx: { el: Element; point: { x: number; y: number }; opts: BaseOptions<any> }): At => ({
  el: ctx.el,
  p: ctx.point,
  mods: ctx.opts.modifiers,
});

const SEMANTIC = 'a[href],label,button[type=submit],input[type=submit],summary';

export const clickSpec: ActionSpec<ClickOptions> = {
  name: 'click',
  methods: [
    {
      name: 'native',
      run: ({ el }) => {
        const h = el as HTMLElement;
        if (typeof h.click !== 'function') throw new Error('element has no click()');
        h.click();
      },
    },
    { name: 'pointer', run: (ctx) => pointerClick(at(ctx)) },
    { name: 'mouse', run: (ctx) => mouseClick(at(ctx)) },
    { name: 'event', run: (ctx) => clickEvent(at(ctx)) },
    {
      // What a real user hits: whatever element is on top at the point.
      name: 'topmost',
      layout: true,
      run: (ctx) => {
        const root = ctx.el.getRootNode() as Partial<Document | ShadowRoot>;
        const finder = typeof root.elementFromPoint === 'function' ? root : ctx.doc;
        const top = finder.elementFromPoint!(ctx.point.x, ctx.point.y);
        if (!top) throw new Error('no element at point');
        pointerClick({ ...at(ctx), el: top });
      },
    },
    { name: 'touch', run: (ctx) => touchTap(at(ctx)) },
    { name: 'keyboard', run: ({ el, opts }) => void keyPress(el, 'Enter', opts.modifiers, true) },
    {
      name: 'semantic',
      supports: (el) => !!el.closest(SEMANTIC),
      run: (ctx) => {
        const { el } = ctx;
        const label = el.closest('label');
        if (label?.control) return clickEvent({ ...at(ctx), el: label.control });
        const a = el.closest('a[href]');
        if (a) return clickEvent({ ...at(ctx), el: a });
        const summary = el.closest('summary');
        if (summary?.parentElement?.tagName === 'DETAILS') {
          const d = summary.parentElement as HTMLDetailsElement;
          d.open = !d.open;
          return;
        }
        const submit = el.closest('button[type=submit],input[type=submit]') as HTMLButtonElement | null;
        const form = submit?.form;
        if (form && submit) {
          if (typeof form.requestSubmit === 'function') form.requestSubmit(submit);
          else fire(form, 'submit');
          return;
        }
        throw new Error('no semantic activation available');
      },
    },
    { name: 'cdp', cdp: true, run: (ctx) => cdpPress(ctx, 'left', 1) },
  ],
};

export function click(target: Target, options?: ClickOptions): Promise<SimuliteResult>;
export function click(options: ClickOptions & { target: Target }): Promise<SimuliteResult>;
export function click(a: Target | ClickOptions, b?: ClickOptions): Promise<SimuliteResult> {
  return runAction(clickSpec, normalize(a, b));
}

// re-exported helpers used by other actions
export { isTarget, keyInit, mouseInit, focusEl };
