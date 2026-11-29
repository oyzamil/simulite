import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import { sleep } from '../core/sleep';
import type { ActionSpec, BaseOptions, Ctx, SimuliteResult, Target } from '../types';
import { cdpMove, cdpModifiers } from '../utils/cdp';
import { fire, pointerInit } from '../utils/events';
import { mouseDown, mouseUp, pointerDown, pointerEnter, pointerUp, touchEnd, touchStart } from '../utils/sequences';
import { mouseInit } from '../utils/events';
import { at } from './click';

export type LongpressMethod = 'pointer' | 'mouse' | 'touch' | 'cdp';
export interface LongpressOptions extends BaseOptions<LongpressMethod> {
  /** Hold time in ms. Default 500. */
  duration?: number;
}

const hold = (o: LongpressOptions) => o.duration ?? 500;

// A real long press fires `click` on release in some browsers; apps that implement
// long-press usually cancel it, so we do not emit one.
export const longpressSpec: ActionSpec<LongpressOptions> = {
  name: 'longpress',
  methods: [
    {
      name: 'pointer',
      run: async (ctx) => {
        const t = at(ctx);
        pointerEnter(t);
        pointerDown(t, 0, 1);
        try {
          await sleep(hold(ctx.opts), ctx.opts.signal);
        } catch (e) {
          fire(ctx.el, 'pointercancel', pointerInit(ctx.point, 0, false, ctx.opts.modifiers));
          throw e;
        }
        pointerUp(t, 0, 1);
      },
    },
    {
      name: 'mouse',
      run: async (ctx) => {
        const t = at(ctx);
        mouseDown(t, 0, 1);
        await sleep(hold(ctx.opts), ctx.opts.signal);
        mouseUp(t, 0, 1);
      },
    },
    {
      name: 'touch',
      run: async (ctx) => {
        const t = at(ctx);
        touchStart(t);
        await sleep(hold(ctx.opts), ctx.opts.signal);
        // Mobile browsers raise contextmenu on a held touch.
        if (hold(ctx.opts) >= 500) {
          fire(ctx.el, 'contextmenu', mouseInit(ctx.point, 2, false, 0, ctx.opts.modifiers));
        }
        touchEnd(t);
      },
    },
    { name: 'cdp', cdp: true, run: (ctx) => cdpHold(ctx) },
  ],
};

async function cdpHold(ctx: Ctx<LongpressOptions>): Promise<void> {
  const { x, y } = ctx.point;
  const modifiers = cdpModifiers(ctx.opts.modifiers);
  await cdpMove(ctx as Ctx);
  await ctx.cdp!.mouse({ type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers });
  await sleep(hold(ctx.opts), ctx.opts.signal);
  await ctx.cdp!.mouse({ type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, modifiers });
}

export function longpress(target: Target, options?: LongpressOptions): Promise<SimuliteResult>;
export function longpress(options: LongpressOptions & { target: Target }): Promise<SimuliteResult>;
export function longpress(a: Target | LongpressOptions, b?: LongpressOptions): Promise<SimuliteResult> {
  return runAction(longpressSpec, normalize(a, b));
}
