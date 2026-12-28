/**
 * The small choices (lib/keep.ts) and the talk with the librarian, kept with the account: inside
 * claude.ai a page has no storage of its own, so without this a reload would forget them.
 */
import { whenBack } from '../lib/again';
import { missed } from '../lib/diary';
import type { Kept as Bonds } from '../lib/bonds';
import { isPage, keep, PAGES, pagesIn } from '../lib/keep';
import type { Round } from '../lib/taste';
import type { Kept as Next } from '../lib/whatnext';
import { account, type Account } from './changes';

const PLACE = 'choices';
/** Older chats are many words that hardly ever change: each page of them has its own document. */
const pagePlace = (key: string) => `chats-${key.slice('talks-'.length)}`;
const REST = 1200; // ms between two writes
type Kept = Record<string, string>;

type All = { [key: string]: unknown };
/** One after the other, each once. */
const joined = (first: string[] = [], then: string[] = []) => [...new Set([...first, ...then])];
/** Somebody said it now, or it was so. */
const latest = (there: All, now: All): All => ({ ...there, ...now });
const lines = (mark: string) => (there: string, now: string) => joined(now.split(mark), there.split(mark)).filter(Boolean).join(mark);
const texts =
  <T>(both: (there: T, now: T) => unknown) =>
  (there: string, now: string) =>
    JSON.stringify(both(JSON.parse(there) as T, JSON.parse(now) as T));

/**
 * What grows over the weeks, and how what was begun anew, because the account hadn't answered yet, goes along with what
 * is there. How long each may become is up to whoever writes it next.
 */
const GROWN: Record<string, (there: string, now: string) => string> = {
  talks: texts<{ id: string }[]>((there, now) => [...now, ...there.filter(({ id }) => !now.some((t) => t.id === id))]),
  // The three that were held out stay, but for those that were passed over now.
  next: texts<Partial<Next>>((there, now) => {
    const passed = now.passed ?? [];
    const held = Object.entries(there.held ?? {}).map(([kind, three]) => [kind, three.map((one) => (one && passed.includes(one.work) ? null : one))] as const);
    return { ...latest(there, now), held: { ...now.held, ...Object.fromEntries(held) }, passed: joined(there.passed?.filter((id) => !passed.includes(id)), passed) };
  }),
  taste: texts<Partial<Round>>((there, now) => ({
    ...latest(there, now),
    kinds: { ...there.kinds, ...now.kinds },
    own: now.own || there.own,
    noted: { ...there.noted, ...now.noted },
    skipped: joined(there.skipped, now.skipped),
    split: joined(there.split, now.split),
    steps: [...(there.steps ?? []), ...(now.steps ?? [])],
    count: (there.count ?? 0) + (now.count ?? 0),
  })),
  bonds: texts<Partial<Bonds>>((there, now) => {
    const minds = { ...there.minds, ...now.minds };
    for (const [book, mind] of Object.entries(minds)) minds[book] = { ...mind, of: { ...there.minds?.[book]?.of, ...mind.of } };
    return { between: [...(now.between ?? []), ...(there.between ?? [])], minds };
  }),
  borrowers: lines('\n'),
  'put-off': (there, now) => joined(there.split(' '), now.split(' ')).join(' '), // the last one comes last
  dropped: lines(' '),
};
/** Begun and taken back, or not to be read: then it is what was there. */
function together(key: string, there: string, now?: string): string {
  try {
    return now ? GROWN[key](there, now) : there;
  } catch {
    return there;
  }
}

let told = () => {};
let writeNow = async () => {};
/** Everything that was chosen is in the account when this is done; it breaks when that can't be. For a page that is about to go. */
export const written = () => writeNow();

/** They have been read. */
export const known = new Promise<void>((done) => (told = done));

/** The pages of older chats that belong to this. */
async function pages(mine: Account, kept: Kept): Promise<Kept> {
  const read = await Promise.all(pagesIn(kept[PAGES]).map(async (key) => [key, (await mine.read<{ text: string }>(pagePlace(key)))?.text] as const));
  return Object.fromEntries(read.filter((page): page is [string, string] => Boolean(page[1])));
}

/** What the account has. Until it answers it is asked again: without that nothing of this visit would be kept. */
async function reading(): Promise<[mine: Account | undefined, kept: Kept]> {
  for (let n = 0; ; n++) {
    try {
      const mine = await account();
      const kept = (await mine?.read<{ kept: Kept }>(PLACE))?.kept ?? {};
      return [mine, { ...kept, ...(mine && (await pages(mine, kept))) }];
    } catch (error) {
      missed('the choices with the account')(error);
      writeNow = () => Promise.reject(error); // nobody may think that it is there, or erased
      await new Promise<void>((next) => void whenBack(next, n));
    }
  }
}

/** Reads them, and from then on writes what changes. Without an account it does nothing. */
export async function choices(): Promise<void> {
  const early = new Map<string, string | undefined>();
  const anew = Object.keys(GROWN).filter((key) => keep.get(key) === undefined);
  keep.lend({}, (key, value) => void early.set(key, value));
  const [mine, found] = await reading();
  if (!mine) return (writeNow = async () => {}), told(), keep.lend({}, () => undefined);
  let all = Object.fromEntries(Object.entries(found).filter(([key]) => !isPage(key)));
  /** Pages of older chats that the account hasn't got yet. */
  const turned = new Map<string, string | undefined>();
  const put = (key: string, value: string | undefined) => {
    if (isPage(key)) return void turned.set(key, value);
    const { [key]: _, ...rest } = all;
    all = value === undefined ? rest : { ...rest, [key]: value };
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  let fresh = false;
  let failed = 0;
  let unsent = false;
  let again: (() => void) | undefined;
  let last: Promise<unknown> = Promise.resolve();
  /** The pages first: a chat may be in two places for a moment, but never in none. */
  const send = () =>
    (last = turned.size
      ? (async () => {
          for (const [key, text] of [...turned]) {
            await mine.write(pagePlace(key), { text: text ?? '' });
            if (turned.get(key) === text) turned.delete(key);
          }
          await mine.write(PLACE, { kept: all });
        })()
      : mine.write(PLACE, { kept: all }));
  writeNow = async () => {
    await last.catch(() => undefined); // or an older one could arrive after it
    clearTimeout(resting);
    resting = undefined;
    fresh = false;
    await send().catch(send);
  };
  const write = () => {
    if (!fresh) return;
    fresh = false;
    clearTimeout(resting);
    resting = setTimeout(() => ((resting = undefined), write()), REST);
    void send().then(
      () => ((failed = 0), (unsent = false)),
      (error) => {
        missed('keeping the choices')(error);
        unsent = true;
        again?.();
        again = whenBack(once, failed++); // or the next change brings it along
      },
    );
  };
  /** Also what didn't arrive before. */
  const once = () => ((fresh ||= unsent), write());
  const change = (key: string, value: string | undefined) => {
    put(key, value);
    fresh = true;
    if (!resting) write(); // a page can be gone the next moment
  };
  /** Back on the screen: what another page kept in the meantime is taken over, or the next write would put the older one in its place. */
  const look = async () => {
    if (globalThis.document?.visibilityState === 'hidden') return;
    await last.catch(() => undefined);
    const before = all;
    const theirs = (await mine.read<{ kept: Kept }>(PLACE).catch(() => undefined))?.kept;
    if (!theirs || all !== before || fresh || unsent || turned.size) return;
    const chats = theirs[PAGES] === all[PAGES] ? {} : await pages(mine, theirs).catch(() => undefined);
    if (!chats || all !== before || fresh || unsent || turned.size) return;
    keep.lend({}, () => undefined);
    for (const key of Object.keys({ ...all, ...theirs })) if (all[key] !== theirs[key]) keep.set(key, theirs[key]);
    for (const [key, text] of Object.entries(chats)) keep.set(key, text);
    keep.lend({}, change);
    all = theirs;
  };
  const there = found;
  keep.lend(there, change);
  // What was chosen while this was being read is newer.
  for (const [key, value] of early) keep.set(key, there[key] && anew.includes(key) ? together(key, there[key], value) : value);
  told();
  for (const event of ['visibilitychange', 'pagehide']) window.addEventListener(event, once);
  window.addEventListener('visibilitychange', () => void look());
}
