import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpPress } from '../utils/cdp';
import { fire, mouseInit } from '../utils/events';
import { clickEvent, keyPress, pointerDown, pointerEnter, pointerUp } from '../utils/sequences';
import { at } from './click';

export type RightclickMethod = 'sequence' | 'event' | 'keyboard' | 'cdp';
export type RightclickOptions = BaseOptions<RightclickMethod>;

const ctxMenu = (ctx: Parameters<typeof at>[0]) =>
  fire(ctx.el, 'contextmenu', mouseInit(ctx.point, 2, false, 0, ctx.opts.modifiers));

export const rightclickSpec: ActionSpec<RightclickOptions> = {
  name: 'rightclick',
  methods: [
    {
      name: 'sequence',
      run: (ctx) => {
        const t = at(ctx);
        pointerEnter(t);
        pointerDown(t, 2, 1);
        pointerUp(t, 2, 1);
        clickEvent(t, 2, 1); // auxclick
        ctxMenu(ctx);
      },
    },
    { name: 'event', run: (ctx) => void ctxMenu(ctx) },
    {
      name: 'keyboard',
      run: (ctx) => {
        if (keyPress(ctx.el, 'ContextMenu', ctx.opts.modifiers)) ctxMenu(ctx);
      },
    },
    { name: 'cdp', cdp: true, run: (ctx) => cdpPress(ctx, 'right', 1) },
  ],
};

export function rightclick(target: Target, options?: RightclickOptions): Promise<SimuliteResult>;
export function rightclick(options: RightclickOptions & { target: Target }): Promise<SimuliteResult>;
export function rightclick(a: Target | RightclickOptions, b?: RightclickOptions): Promise<SimuliteResult> {
  return runAction(rightclickSpec, normalize(a, b));
}
