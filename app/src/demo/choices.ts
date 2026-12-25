/**
 * The small choices (lib/keep.ts) and the talk with the librarian, kept with the account: inside
 * claude.ai a page has no storage of its own, so without this a reload would forget them.
 */
import { whenBack } from '../lib/again';
import { missed } from '../lib/diary';
import { keep } from '../lib/keep';
import { account, type Account } from './changes';

const PLACE = 'choices';
const REST = 1200; // ms between two writes
type Kept = Record<string, string>;

/** What grows over the weeks. Begun anew because the account hadn't answered yet, it doesn't take the place of what is there. */
const GROWN = ['talks', 'next', 'taste', 'bonds', 'borrowers', 'put-off', 'dropped'];
type Talks = { id: string }[];
/** The talks of both; of the others what was there. */
const together = (key: string, there: string, begun?: string) => {
  if (key !== 'talks' || !begun) return there;
  const fresh = JSON.parse(begun) as Talks;
  return JSON.stringify([...fresh, ...(JSON.parse(there) as Talks).filter(({ id }) => !fresh.some((t) => t.id === id))]);
};

let told = () => {};
let writeNow = async () => {};
/** Everything that was chosen is in the account when this is done; it breaks when that can't be. For a page that is about to go. */
export const written = () => writeNow();

/** They have been read. */
export const known = new Promise<void>((done) => (told = done));

/** What the account has. Until it answers it is asked again: without that nothing of this visit would be kept. */
async function reading(): Promise<[mine: Account | undefined, kept: Kept]> {
  for (let n = 0; ; n++) {
    try {
      const mine = await account();
      return [mine, (await mine?.read<{ kept: Kept }>(PLACE))?.kept ?? {}];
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
  const anew = GROWN.filter((key) => keep.get(key) === undefined);
  keep.lend({}, (key, value) => void early.set(key, value));
  const [mine, found] = await reading();
  if (!mine) return (writeNow = async () => {}), told(), keep.lend({}, () => undefined);
  let all = found;
  const put = (key: string, value: string | undefined) => {
    const { [key]: _, ...rest } = all;
    all = value === undefined ? rest : { ...rest, [key]: value };
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  let fresh = false;
  let failed = 0;
  let unsent = false;
  let again: (() => void) | undefined;
  let last: Promise<unknown> = Promise.resolve();
  const send = () => (last = mine.write(PLACE, { kept: all }));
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
  const there = all;
  keep.lend(there, change);
  // What was chosen while this was being read is newer.
  for (const [key, value] of early) keep.set(key, there[key] && anew.includes(key) ? together(key, there[key], value) : value);
  told();
  for (const event of ['visibilitychange', 'pagehide']) window.addEventListener(event, once);
}
