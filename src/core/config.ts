import type { BaseOptions } from '../types';

let defaults: Partial<BaseOptions<any>> = {};

/** Set global defaults, e.g. `configure({ cdp, debug: true })`. Merges. */
export function configure(options: Partial<BaseOptions<any>>): void {
  defaults = { ...defaults, ...options };
}

export function resetConfig(): void {
  defaults = {};
}

export function getDefaults(): Partial<BaseOptions<any>> {
  return defaults;
}
