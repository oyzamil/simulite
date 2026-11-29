import { check, toggle, uncheck } from './actions/check';
import { click } from './actions/click';
import { dblclick } from './actions/dblclick';
import { clear, fill } from './actions/fill';
import { blur, focus } from './actions/focus';
import { hover, unhover } from './actions/hover';
import { longpress } from './actions/longpress';
import { rightclick } from './actions/rightclick';
import { configure, resetConfig } from './core/config';
import { SimuliteError } from './errors';
import { retry, sleep, waitFor } from './wait';

export {
  blur,
  check,
  clear,
  click,
  configure,
  dblclick,
  dblclick as dbclick,
  fill,
  focus,
  hover,
  longpress,
  resetConfig,
  retry,
  rightclick,
  SimuliteError,
  sleep,
  toggle,
  uncheck,
  unhover,
  waitFor,
};

export type { CheckMethod, CheckOptions } from './actions/check';
export type { ClickMethod, ClickOptions } from './actions/click';
export type { DblclickMethod, DblclickOptions } from './actions/dblclick';
export type { FillMethod, FillOptions } from './actions/fill';
export type { BlurMethod, BlurOptions, FocusMethod, FocusOptions } from './actions/focus';
export type { HoverMethod, HoverOptions, UnhoverMethod, UnhoverOptions } from './actions/hover';
export type { LongpressMethod, LongpressOptions } from './actions/longpress';
export type { RightclickMethod, RightclickOptions } from './actions/rightclick';
export type { RetryOptions, WaitOptions } from './wait';
export type {
  ActionSpec,
  Attempt,
  BaseOptions,
  CdpAdapter,
  CdpMouseEvent,
  Ctx,
  MethodDef,
  Modifiers,
  Point,
  SimuliteResult,
  Target,
} from './types';

const simulite = {
  click,
  dblclick,
  dbclick: dblclick,
  rightclick,
  longpress,
  hover,
  unhover,
  fill,
  clear,
  focus,
  blur,
  check,
  uncheck,
  toggle,
  waitFor,
  retry,
  sleep,
  configure,
  resetConfig,
};

export default simulite;
