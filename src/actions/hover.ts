import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import { sleep } from '../core/sleep';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpMove } from '../utils/cdp';
import { fire, mouseInit } from '../utils/events';
import { mouseEnter, mouseLeave, pointerEnter, pointerLeave } from '../utils/sequences';
import { at } from './click';

export type HoverMethod = 'pointer' | 'mouse' | 'event' | 'cdp';
export interface HoverOptions extends BaseOptions<HoverMethod> {
  /** Dwell time in ms after entering. Default 0. */
  duration?: number;
}

export const hoverSpec: ActionSpec<HoverOptions> = {
  name: 'hover',
  methods: [
    {
      name: 'pointer',
      run: async (ctx) => {
        pointerEnter(at(ctx));
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
      },
    },
    {
      name: 'mouse',
      run: async (ctx) => {
        mouseEnter(at(ctx));
        fire(ctx.el, 'mousemove', mouseInit(ctx.point, 0, false, 0, ctx.opts.modifiers));
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
      },
    },
    {
      name: 'event',
      run: async (ctx) => {
        fire(ctx.el, 'mouseover', mouseInit(ctx.point, 0, false, 0, ctx.opts.modifiers));
        fire(ctx.el, 'mousemove', mouseInit(ctx.point, 0, false, 0, ctx.opts.modifiers));
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
      },
    },
    {
      name: 'cdp',
      cdp: true,
      run: async (ctx) => {
        await cdpMove(ctx);
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
      },
    },
  ],
};

export type UnhoverMethod = 'pointer' | 'mouse' | 'event' | 'cdp';
export type UnhoverOptions = BaseOptions<UnhoverMethod>;

export const unhoverSpec: ActionSpec<UnhoverOptions> = {
  name: 'unhover',
  methods: [
    { name: 'pointer', run: (ctx) => pointerLeave(at(ctx)) },
    { name: 'mouse', run: (ctx) => mouseLeave(at(ctx)) },
    { name: 'event', run: (ctx) => void fire(ctx.el, 'mouseout', mouseInit(ctx.point, 0, false, 0, ctx.opts.modifiers)) },
    {
      name: 'cdp',
      cdp: true,
      // Park pointer in the viewport corner.
      run: (ctx) => ctx.cdp!.mouse({ type: 'mouseMoved', x: 0, y: 0 }),
    },
  ],
};

export function hover(target: Target, options?: HoverOptions): Promise<SimuliteResult>;
export function hover(options: HoverOptions & { target: Target }): Promise<SimuliteResult>;
export function hover(a: Target | HoverOptions, b?: HoverOptions): Promise<SimuliteResult> {
  return runAction(hoverSpec, normalize(a, b));
}

export function unhover(target: Target, options?: UnhoverOptions): Promise<SimuliteResult>;
export function unhover(options: UnhoverOptions & { target: Target }): Promise<SimuliteResult>;
export function unhover(a: Target | UnhoverOptions, b?: UnhoverOptions): Promise<SimuliteResult> {
  return runAction(unhoverSpec, normalize(a, b));
}
