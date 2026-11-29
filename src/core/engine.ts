import { SimuliteError } from '../errors';
import type { ActionSpec, Attempt, BaseOptions, Ctx, MethodDef, SimuliteResult } from '../types';
import { detectLayout, getPoint, notActionable, resolveTarget, winOf } from '../utils/dom';
import { getDefaults } from './config';
import { sleep } from './sleep';

function planMethods<O extends BaseOptions<any>>(spec: ActionSpec<O>, opts: O): MethodDef<O>[] {
  const names = spec.methods.map((m) => m.name);
  if (opts.method === undefined) return spec.methods;
  const req = Array.isArray(opts.method) ? opts.method : [opts.method];
  for (const r of req) {
    if (!names.includes(r)) {
      throw new SimuliteError(`Unknown ${spec.name} method "${r}". Available: ${names.join(', ')}`);
    }
  }
  const first = req.map((n) => spec.methods.find((m) => m.name === n)!);
  if (opts.strict) return first;
  return [...first, ...spec.methods.filter((m) => !req.includes(m.name))];
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function runAction<O extends BaseOptions<any>>(
  spec: ActionSpec<O>,
  input: O,
): Promise<SimuliteResult> {
  const opts = { ...getDefaults(), ...input } as O;
  if (opts.target === undefined) throw new SimuliteError(`${spec.name}: target is required`);

  const order = planMethods(spec, opts);
  const rounds = Math.max(0, opts.retries ?? 0) + 1;
  const interval = opts.interval ?? 100;
  const started = Date.now();
  const attempts: Attempt[] = [];
  const log = (a: Attempt) => {
    attempts.push(a);
    if (opts.debug) console.debug(`[simulite] ${spec.name}`, a);
  };
  let lastEl: Element | null = null;

  const finish = (method: string | null): SimuliteResult => {
    const result: SimuliteResult = { ok: method !== null, method, attempts, target: lastEl };
    if (!result.ok && opts.throw) {
      throw new SimuliteError(`${spec.name} failed after ${attempts.length} attempt(s)`, result);
    }
    return result;
  };

  for (let round = 0; round < rounds; round++) {
    if (opts.signal?.aborted) throw opts.signal.reason ?? new DOMException('Aborted', 'AbortError');

    const el = resolveTarget(opts.target, opts.root);
    if (!el) {
      log({ method: 'resolve', ok: false, error: 'target not found' });
    } else {
      lastEl = el;
      const win = winOf(el);
      const layout = opts.layout ?? detectLayout(win);
      const reason = opts.force ? null : notActionable(el, layout, win);

      if (reason) {
        log({ method: 'actionability', ok: false, error: reason });
      } else if (spec.skipIf?.(el, opts)) {
        log({ method: 'noop', ok: true });
        return finish('noop');
      } else {
        if (opts.scrollIntoView !== false && layout) {
          try {
            (el as HTMLElement).scrollIntoView?.({ block: 'center', inline: 'center' });
          } catch {
            /* ignore */
          }
        }
        const ctx: Ctx<O> = {
          el,
          opts,
          win,
          doc: el.ownerDocument,
          point: getPoint(el, opts.position),
          layout,
          cdp: opts.cdp,
        };
        const verify = opts.verify ?? (spec.defaultVerify ? (e: Element) => spec.defaultVerify!(e, opts) : undefined);

        for (const m of order) {
          if (m.cdp && !ctx.cdp) {
            log({ method: m.name, ok: false, skipped: true, error: 'no cdp adapter' });
            continue;
          }
          if (m.layout && !layout) {
            log({ method: m.name, ok: false, skipped: true, error: 'needs real layout' });
            continue;
          }
          if (m.supports && !m.supports(el, opts)) {
            log({ method: m.name, ok: false, skipped: true, error: 'not supported for this element' });
            continue;
          }
          try {
            await m.run(ctx);
            if (verify) {
              await sleep(0, opts.signal);
              if (!(await verify(el))) {
                log({ method: m.name, ok: false, error: 'verify failed' });
                continue;
              }
            }
            log({ method: m.name, ok: true });
            return finish(m.name);
          } catch (e) {
            if (opts.signal?.aborted) throw e;
            log({ method: m.name, ok: false, error: errMsg(e) });
          }
        }
      }
    }

    if (round < rounds - 1) {
      if (opts.timeout !== undefined && Date.now() - started >= opts.timeout) break;
      await sleep(interval, opts.signal);
    }
  }
  return finish(null);
}
