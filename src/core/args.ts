import type { BaseOptions, Target } from '../types';

export function isTarget(x: unknown): x is Target {
  return (
    typeof x === 'string' ||
    (typeof x === 'object' && x !== null && (x as Node).nodeType === 1)
  );
}

/** Accept `(target, opts)` or `({ target, ...opts })`. */
export function normalize<O extends BaseOptions<any>>(a: Target | O, b?: O): O {
  return (isTarget(a) ? { ...b, target: a } : a) as O;
}
