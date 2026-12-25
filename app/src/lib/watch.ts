/**
 * Notices by itself what goes wrong on this phone, and has it written in the log (diary.ts): errors nobody caught, a page
 * that stands still, is zoomed or can be pushed aside, taps that do nothing, and pages that were made anew. It listens
 * only, and looks no further than it has to: a finger never waits for it.
 */
import { begin, broke, finger, note, save } from './diary';
import { deviceName } from './device';
import { keep } from './keep';

const SLOW_START = 6; // seconds until there is something on the screen
const NEVER = 30;
const FROZEN = 1000; // ms in which nothing moves
const SETTLED = 4000; // ms after the start; by then it is known what the page may do
const NEAR = 24; // px
const SOON = 1500; // ms between two taps that belong together
const HEARD = 700; // ms in which a tap does something

const page = () => document.documentElement;

/** What something on the screen is, by the names it has in the code. Never what it says. */
function called(el: Element): string {
  const names = (one: Element) => [one.localName, ...[...one.classList].slice(0, 2)].join('.');
  const button = el.closest('button, a, label, [role="button"], summary');
  const it = button ?? el;
  return [names(it), (it as HTMLButtonElement).disabled && 'off', it.parentElement && `in ${names(it.parentElement)}`].filter(Boolean).join(' ');
}

// ------------------------------------------------------------------------------- what phone this is

interface Agent {
  brands?: { brand: string; version: string }[];
  platform?: string;
}

function browser(): string {
  const { userAgent, userAgentData } = navigator as Navigator & { userAgentData?: Agent };
  const brand = userAgentData?.brands?.filter(({ brand }) => !/not.?a.?brand|^chromium$/i.test(brand)).map(({ brand, version }) => `${brand} ${version}`).join(', ');
  const known = /(?:SamsungBrowser|Firefox|FxiOS|CriOS|EdgA?|OPR|Chrome|Version)\/\d+/.exec(userAgent)?.[0].replace('/', ' ');
  const system = /Android \d+|(?:iPhone )?OS \d+|Windows NT \d+|Mac OS X \d+|Linux/.exec(userAgent)?.[0];
  return [brand || ('brave' in navigator ? 'Brave' : known), brand && known, system].filter(Boolean).join(', ');
}

const framed = () => {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
};

/** The preview in the Claude app of a phone, which keeps the camera and the microphone from it. */
export const inClaudeApp = () => ('claude' in window || framed()) && /; wv\)|\bClaude\b/.test(navigator.userAgent);

/** In the Claude app, on claude.ai in a browser, on the home screen, or just in a browser. */
function inside(): string {
  if ('claude' in window || framed()) return inClaudeApp() ? 'the Claude app' : 'a page of claude.ai';
  return matchMedia('(display-mode: standalone)').matches ? 'the home screen' : 'a browser';
}

/** Which phone a line belongs to, in a few letters that say nothing by themselves. */
const short = (text: string) => ([...text].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) | 0, 7) >>> 0).toString(36);

const fixed = () => {
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return { phone: deviceName(), browser: browser(), inside: inside(), memory: deviceMemory && `${deviceMemory} GB`, cores: hardwareConcurrency ? String(hardwareConcurrency) : undefined };
};

const allowed = async (name: string) => {
  const policy = (document as { featurePolicy?: { allowsFeature: (name: string) => boolean } }).featurePolicy;
  if (policy && !policy.allowsFeature(name)) return `${name} never`;
  try {
    const { state } = await navigator.permissions.query({ name: name as PermissionName });
    return `${name} ${{ granted: 'yes', denied: 'no', prompt: 'asks' }[state]}`;
  } catch {
    return `${name} unknown`;
  }
};

const stores = () => {
  try {
    localStorage.getItem('');
    return 'storage yes';
  } catch {
    return 'storage no';
  }
};

async function introduce() {
  const may = [await allowed('camera'), await allowed('microphone'), stores(), `barcodes ${window.BarcodeDetector ? 'yes' : 'no'}`];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  note('phone', { ...fixed(), screen: `${screen.width}x${screen.height} at ${devicePixelRatio.toFixed(2)}`, page: `${innerWidth}x${innerHeight}`, looks: [keep.get('look') || 'study', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark phone' : 'light phone', calm && 'less motion'].filter(Boolean).join(', '), may: may.join(', '), offers: keep.get('offers') });
}

// ------------------------------------------------------------------------------------- how it starts

let there = false;
/** The library is on the screen. */
export function started() {
  if (there) return;
  there = true;
  const seconds = performance.now() / 1000;
  if (seconds > SLOW_START && !wasAway) note('start', { why: 'slow', seconds });
}

let wasAway = false;

function madeAnew() {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  // In the preview its frame remembers the last place through a reload (demo/return.ts).
  const again = /^shelf:(\{.*\})$/.exec(window.name)?.[1];
  const why = (document as { wasDiscarded?: boolean }).wasDiscarded ? 'the phone had put it away' : visit?.type === 'reload' || again ? 'loaded again' : undefined;
  if (!why) return;
  let after: number | undefined;
  try {
    after = again ? (Date.now() - (JSON.parse(again) as { at: number }).at) / 1000 : undefined;
  } catch {
    /* it isn't ours */
  }
  note('reload', { why, seconds: after });
}

// ---------------------------------------------------------------------------------- what goes wrong

function freezes() {
  const types = PerformanceObserver.supportedEntryTypes;
  const type = ['long-animation-frame', 'longtask'].find((t) => types.includes(t));
  if (!type) return;
  let back = 0; // a phone that was put away is no frozen page
  document.addEventListener('visibilitychange', () => (back = performance.now()));
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as (PerformanceEntry & { scripts?: { duration: number; sourceURL?: string; sourceCharPosition?: number }[] })[]) {
      if (entry.duration < FROZEN || document.hidden || (back && entry.startTime < back + 1000)) continue;
      const longest = entry.scripts?.toSorted((a, b) => b.duration - a.duration)[0];
      const file = /([\w.-]{1,60}\.(?:m?js|tsx?))/.exec(longest?.sourceURL ?? '')?.[1];
      note('freeze', { seconds: entry.duration / 1000, at: file && `${file}:${longest!.sourceCharPosition}` });
    }
  }).observe({ type });
}

/** The page itself is larger than it should be, or can be pushed aside. */
function shape() {
  let zoomed = false;
  let aside = false;
  const look = () => {
    const scale = visualViewport?.scale ?? 1;
    if (scale > 1.02 !== zoomed) {
      zoomed = !zoomed;
      if (zoomed) note('zoom', { scale });
    }
    const by = Math.round(Math.max(window.scrollX, page().scrollLeft, document.body.scrollLeft));
    if (by > 1 !== aside) {
      aside = !aside;
      if (aside) note('sideways', { pixels: by, what: wide() });
    }
  };
  /** Once it stands still, and no finger is on it. */
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(look, 400);
  };
  visualViewport?.addEventListener('resize', later, { passive: true });
  visualViewport?.addEventListener('scroll', later, { passive: true });
  addEventListener('scroll', later, { passive: true });
}

/** What sticks out at the side. Only asked when something does. */
function wide(): string | undefined {
  const out = [...document.querySelectorAll('main *')].slice(0, 3000).find((el) => el.getBoundingClientRect().right + window.scrollX > page().clientWidth + 1);
  return out && called(out);
}

/** The third tap in a row on the same spot, while nothing on the page changed since the second. */
function taps() {
  let last: { x: number; y: number; at: number; count: number } | undefined;
  let start: { x: number; y: number } | undefined;
  let changed = false;
  let watching: MutationObserver | undefined;
  let over: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(over);
    watching?.disconnect();
    watching = undefined;
  };
  const down = ({ isPrimary, clientX: x, clientY: y }: PointerEvent) => {
    start = isPrimary ? { x, y } : undefined;
  };
  const up = ({ isPrimary, clientX: x, clientY: y, timeStamp: at, target }: PointerEvent) => {
    if (!isPrimary) return;
    const el = target as Element;
    // A room in 3D shows what a tap does in its picture; in a field taps choose words.
    if (!start || Math.hypot(x - start.x, y - start.y) > 10 || !el.closest || el.closest('canvas, input, textarea, video')) return void (last = undefined);
    const again = last && at - last.at < SOON && Math.hypot(x - last.x, y - last.y) < NEAR;
    last = { x, y, at, count: again ? last!.count + 1 : 1 };
    if (last.count === 2) {
      stop();
      changed = false;
      watching = new MutationObserver(() => {
        changed = true;
        stop();
      });
      watching.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
      over = setTimeout(stop, SOON + HEARD); // there was no third
    } else if (last.count === 3 && !changed) {
      const [what, before] = [called(el), scrollY];
      clearTimeout(over);
      over = setTimeout(() => {
        if (!changed && scrollY === before) note('tap', { what });
        stop();
      }, HEARD);
    }
  };
  addEventListener('pointerdown', down, { capture: true, passive: true });
  addEventListener('pointerup', up, { capture: true, passive: true });
  addEventListener('pointercancel', (e) => void (e.isPrimary && (start = last = undefined)), { capture: true, passive: true });
}

/** While a finger is on the screen, also one that scrolls, nothing is written. */
function fingers() {
  const count = ({ touches }: TouchEvent) => finger(touches.length > 0);
  for (const event of ['touchstart', 'touchend', 'touchcancel'] as const) addEventListener(event, count, { capture: true, passive: true });
}

/** Begins to look. `screen` tells what is on the screen, by its name in the code. */
export function watch(screen: () => string) {
  const attempt = (look: () => void) => {
    try {
      look();
    } catch {
      /* a browser that doesn't know this */
    }
  };
  addEventListener('error', (e) => e.error && broke(e.error, 'window'));
  addEventListener('unhandledrejection', (e) => broke(e.reason, 'promise'));
  attempt(() => {
    // The name of the script changes with every change of the app.
    const script = /([\w-]+)\.js/.exec(document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '')?.[1];
    begin(short(JSON.stringify(fixed())), [import.meta.env.VITE_BUILD as string | undefined, script].filter(Boolean).join(' ') || 'dev', screen);
  });
  for (const look of [madeAnew, freezes, shape, taps, fingers]) attempt(look);
  wasAway = document.hidden;
  document.addEventListener('visibilitychange', () => (wasAway = true), { once: true });
  setTimeout(() => void introduce().catch(() => undefined), SETTLED);
  setTimeout(() => there || wasAway || note('start', { why: 'still not there', seconds: NEVER }), NEVER * 1000);
  // Last, so that whoever has something to say when the phone is put away has said it.
  addEventListener('visibilitychange', () => document.hidden && void save());
  addEventListener('pagehide', () => void save());
}
