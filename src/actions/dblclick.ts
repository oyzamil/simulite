import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpPress } from '../utils/cdp';
import { fire, mouseInit } from '../utils/events';
import { clickEvent, pointerClick, touchTap } from '../utils/sequences';
import { at } from './click';

export type DblclickMethod = 'sequence' | 'native' | 'event' | 'touch' | 'cdp';
export type DblclickOptions = BaseOptions<DblclickMethod>;

const dbl = (ctx: Parameters<typeof at>[0]) =>
  fire(ctx.el, 'dblclick', mouseInit(ctx.point, 0, false, 2, ctx.opts.modifiers));

export const dblclickSpec: ActionSpec<DblclickOptions> = {
  name: 'dblclick',
  methods: [
    {
      name: 'sequence',
      run: (ctx) => {
        pointerClick(at(ctx), 1);
        pointerClick(at(ctx), 2);
        dbl(ctx);
      },
    },
    {
      name: 'native',
      run: (ctx) => {
        const h = ctx.el as HTMLElement;
        if (typeof h.click !== 'function') throw new Error('element has no click()');
        h.click();
        h.click();
        dbl(ctx);
      },
    },
    { name: 'event', run: (ctx) => void dbl(ctx) },
    {
      name: 'touch',
      run: (ctx) => {
        touchTap(at(ctx), 1);
        touchTap(at(ctx), 2);
        dbl(ctx);
      },
    },
    { name: 'cdp', cdp: true, run: (ctx) => cdpPress(ctx, 'left', 2) },
  ],
};

export function dblclick(target: Target, options?: DblclickOptions): Promise<SimuliteResult>;
export function dblclick(options: DblclickOptions & { target: Target }): Promise<SimuliteResult>;
export function dblclick(a: Target | DblclickOptions, b?: DblclickOptions): Promise<SimuliteResult> {
  return runAction(dblclickSpec, normalize(a, b));
}

export { clickEvent };
