/** The log of problems (lib/diary.ts) of the real app: on this phone, and a copy with the server at home for whoever repairs it. */
import { api } from '../api';
import { clock, keepIn, log, type Home, type Kept, type Line } from '../lib/diary';
import { local } from './local';
import { signedIn } from './store';

const NAME = 'log';
/** How often the server has heard of each line. */
const TOLD = 'log-told';
const PAUSE = 60; // seconds between two times
const SHORT = 10; // when the phone is put away, which may be for good
const AT_ONCE = 100; // lines

let since: (() => number) | undefined;

async function tell(lines: Line[], pause = PAUSE) {
  if (!log.on || !signedIn() || navigator.onLine === false || (since && since() < pause)) return;
  const told = (await local.get<Record<string, number>>(TOLD)) ?? {};
  const news = lines.filter((line) => (told[line.id] ?? 0) < (line.n ?? 1)).slice(0, AT_ONCE);
  if (!news.length) return;
  since = clock();
  await api.log(news);
  const known = Object.fromEntries(lines.flatMap((line) => (told[line.id] ? [[line.id, told[line.id]]] : [])));
  await local.set(TOLD, { ...known, ...Object.fromEntries(news.map((line) => [line.id, line.n ?? 1])) });
}

const home: Home = {
  read: () => local.get<Kept>(NAME),
  write: async (log) => {
    await local.set(NAME, log);
    await tell(log.lines).catch(() => undefined); // it goes along the next time
  },
  clear: async () => {
    await api.clearLog();
    await local.remove(TOLD);
  },
};

export function keepAtHome() {
  document.addEventListener('visibilitychange', () => document.hidden && void tell(log.lines, SHORT).catch(() => undefined));
  return keepIn(home);
}
