import type { Ctx, Modifiers } from '../types';

export function cdpModifiers(m?: Modifiers): number {
  return (m?.alt ? 1 : 0) | (m?.ctrl ? 2 : 0) | (m?.meta ? 4 : 0) | (m?.shift ? 8 : 0);
}

export async function cdpMove(ctx: Ctx): Promise<void> {
  const { x, y } = ctx.point;
  await ctx.cdp!.mouse({ type: 'mouseMoved', x, y, modifiers: cdpModifiers(ctx.opts.modifiers) });
}

export async function cdpPress(ctx: Ctx, button: 'left' | 'right', clicks = 1): Promise<void> {
  const { x, y } = ctx.point;
  const modifiers = cdpModifiers(ctx.opts.modifiers);
  const buttons = button === 'left' ? 1 : 2;
  await cdpMove(ctx);
  for (let i = 1; i <= clicks; i++) {
    await ctx.cdp!.mouse({ type: 'mousePressed', x, y, button, buttons, clickCount: i, modifiers });
    await ctx.cdp!.mouse({ type: 'mouseReleased', x, y, button, buttons: 0, clickCount: i, modifiers });
  }
}
