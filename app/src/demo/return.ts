/**
 * Back to where somebody was. claude.ai makes this page anew once, after a permission for the camera
 * or for Claude, and a phone may do it while its camera app is open. The frame has no storage of its
 * own, but its name lives through a reload. A new frame has no name either: for that the screens that
 * ask for something are written down with the account, for a short while.
 */
import { go, parse } from '../lib/router';

interface Place {
  path: string;
  at: number;
}

const NAME = 'shelf:';
const STAY = 10 * 60_000;
const ASKED = 2 * 60_000; // the account is also asked by other tabs and phones
const ASKING = new Set(['scan-session', 'lens', 'ask']);

const here = () => (history.state as { path?: string; depth?: number } | null) ?? {};
const isStart = () => here().path === '/' && !here().depth;
const isFresh = ({ path, at }: Place, ms: number) => path !== '/' && Date.now() - at < ms && parse(path).name !== 'lost';
let written = false;

/** Before anything is shown: the place this frame remembers, or else the one the account does. */
export function comeBack() {
  if (!isStart()) return;
  try {
    const last = JSON.parse(window.name.slice(NAME.length)) as Place;
    if (window.name.startsWith(NAME) && isFresh(last, STAY)) return go(last.path, { replace: true, still: true });
  } catch {
    /* it has no name yet */
  }
  void kept().then((last) => last && isStart() && isFresh(last, ASKED) && go(last.path, { replace: true, still: true }));
}

const account = async () => (await import('./changes')).account();
const kept = async () => (await account())?.read<Place>('at').catch(() => undefined);

/** This is where somebody is now. `asks`: the camera of the phone opens over it. */
export function stay(asks = false) {
  const { path = '/' } = here();
  const place: Place = { path, at: Date.now() };
  window.name = NAME + JSON.stringify(place);
  const asking = asks || ASKING.has(parse(path).name);
  if (!asking && !written) return;
  written = asking;
  void account()
    .then((mine) => mine?.write('at', asking ? place : { path: '/', at: 0 }))
    .catch(() => undefined);
}
