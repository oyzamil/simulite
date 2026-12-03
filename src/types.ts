export type Target = Element | string;

export interface Point {
  x: number;
  y: number;
}

export interface Modifiers {
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
}

/** Minimal Chrome DevTools Protocol mouse event (Input.dispatchMouseEvent). */
export interface CdpMouseEvent {
  type: 'mouseMoved' | 'mousePressed' | 'mouseReleased';
  x: number;
  y: number;
  button?: 'none' | 'left' | 'middle' | 'right';
  buttons?: number;
  clickCount?: number;
  modifiers?: number;
}

/** Minimal Chrome DevTools Protocol key event (Input.dispatchKeyEvent). */
export interface CdpKeyEvent {
  type: 'keyDown' | 'keyUp';
  key: string;
  code?: string;
  /** Character the key types. Set for printable keys and Enter ("\r"). */
  text?: string;
  windowsVirtualKeyCode?: number;
  modifiers?: number;
}

/** Trusted-event backend. See `simulite/cdp`. */
export interface CdpAdapter {
  mouse(event: CdpMouseEvent): Promise<void>;
  insertText(text: string): Promise<void>;
  /** Needed by `press` with method 'cdp'. */
  key?(event: CdpKeyEvent): Promise<void>;
}

export interface BaseOptions<M extends string = string> {
  /** Element or selector. Selector supports shadow piercing: `host >>> button`. */
  target?: Target;
  /** Root for selector lookup. Default: document. */
  root?: ParentNode;
  /** Method name, or ordered list of names. Tried first. */
  method?: M | M[];
  /** Only try the requested method(s). No fallback cascade. */
  strict?: boolean;
  /** Success check run after each method. Falsy → try next method. */
  verify?: (el: Element) => boolean | Promise<boolean>;
  /** Skip actionability checks (attached, enabled, visible). */
  force?: boolean;
  /** Scroll target into view before acting. Default true (real layout only). */
  scrollIntoView?: boolean;
  /** Offset from element top-left. Default: center. */
  position?: { x: number; y: number };
  modifiers?: Modifiers;
  /** Extra full-cascade rounds after the first. Default 0. */
  retries?: number;
  /** Ms between rounds. Default 100. */
  interval?: number;
  /** Cap on total ms spent across retry rounds. */
  timeout?: number;
  signal?: AbortSignal;
  /** Trusted-event adapter. Enables the 'cdp' method. */
  cdp?: CdpAdapter;
  /** Override layout detection (jsdom/happy-dom → false). */
  layout?: boolean;
  /** Log each attempt via console.debug. */
  debug?: boolean;
  /** Throw SimuliteError instead of returning ok:false. */
  throw?: boolean;
}

export interface Attempt {
  method: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export interface SimuliteResult {
  ok: boolean;
  /** Method that succeeded. null on failure. 'noop' if already in desired state. */
  method: string | null;
  attempts: Attempt[];
  target: Element | null;
}

export type Win = Window & typeof globalThis;

export interface Ctx<O extends BaseOptions<any> = BaseOptions<any>> {
  el: Element;
  opts: O;
  win: Win;
  doc: Document;
  point: Point;
  layout: boolean;
  cdp?: CdpAdapter;
}

export interface MethodDef<O extends BaseOptions<any> = BaseOptions<any>> {
  name: string;
  /** Needs real layout (coordinates, elementFromPoint). Skipped in jsdom. */
  layout?: boolean;
  /** Needs a CdpAdapter. */
  cdp?: boolean;
  supports?: (el: Element, opts: O) => boolean;
  run: (ctx: Ctx<O>) => void | Promise<void>;
}

export interface ActionSpec<O extends BaseOptions<any> = BaseOptions<any>> {
  name: string;
  methods: MethodDef<O>[];
  /** Built-in success check used when the user gives no `verify`. */
  defaultVerify?: (el: Element, opts: O) => boolean;
  /** Return true → nothing to do. Result: ok, method 'noop'. */
  skipIf?: (el: Element, opts: O) => boolean;
}
