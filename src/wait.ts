import { SimuliteError } from './errors';
import { sleep } from './core/sleep';
import { resolveTarget } from './utils/dom';

export interface WaitOptions {
  /** Default 5000. */
  timeout?: number;
  /** Default 50. */
  interval?: number;
  signal?: AbortSignal;
  root?: ParentNode;
}

/** Wait for a selector to match, or a function to return a truthy value. */
export async function waitFor<T = Element>(
  condition: string | (() => T | null | undefined | false | Promise<T | null | undefined | false>),
  { timeout = 5000, interval = 50, signal, root }: WaitOptions = {},
): Promise<T> {
  const started = Date.now();
  for (;;) {
    const value =
      typeof condition === 'string'
        ? (resolveTarget(condition, root) as unknown as T | null)
        : await condition();
    if (value) return value;
    if (Date.now() - started >= timeout) {
      throw new SimuliteError(`waitFor timed out after ${timeout}ms`);
    }
    await sleep(interval, signal);
  }
}

export interface RetryOptions {
  /** Extra attempts after the first. Default 3. */
  retries?: number;
  /** Initial delay ms. Default 100. */
  delay?: number;
  /** Delay multiplier per retry. Default 2. */
  backoff?: number;
  signal?: AbortSignal;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export async function retry<T>(
  fn: (attempt: number) => T | Promise<T>,
  { retries = 3, delay = 100, backoff = 2, signal, shouldRetry }: RetryOptions = {},
): Promise<T> {
  let wait = delay;
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (e) {
      if (attempt >= retries || shouldRetry?.(e, attempt) === false) throw e;
      await sleep(wait, signal);
      wait *= backoff;
    }
  }
}

export { sleep };
