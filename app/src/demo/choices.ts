/**
 * The small choices (lib/keep.ts) and the talk with the librarian, kept with the account: inside
 * claude.ai a page has no storage of its own, so without this a reload would forget them.
 */
import { missed } from '../lib/diary';
import { keep } from '../lib/keep';
import { account } from './changes';

const PLACE = 'choices';
const REST = 1200; // ms between two writes
type Kept = Record<string, string>;

let told = () => {};
/** They have been read. */
export const known = new Promise<void>((done) => (told = done));

/** Reads them, and from then on writes what changes. Without an account it does nothing. */
export async function choices(): Promise<void> {
  const early = new Map<string, string | undefined>();
  keep.lend({}, (key, value) => void early.set(key, value));
  const mine = await account();
  if (!mine) return told(), keep.lend({}, () => undefined);
  let all: Kept = (await mine.read<{ kept: Kept }>(PLACE))?.kept ?? {};
  const put = (key: string, value: string | undefined) => {
    const { [key]: _, ...rest } = all;
    all = value === undefined ? rest : { ...rest, [key]: value };
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  let fresh = false;
  const write = () => {
    if (!fresh) return;
    fresh = false;
    clearTimeout(resting);
    resting = setTimeout(() => ((resting = undefined), write()), REST);
    void mine.write(PLACE, { kept: all }).catch(missed('keeping the choices')); // the next change brings it along
  };
  const change = (key: string, value: string | undefined) => {
    put(key, value);
    fresh = true;
    if (!resting) write(); // a page can be gone the next moment
  };
  // What was chosen while this was being read is newer.
  for (const [key, value] of early) change(key, value);
  keep.lend(all, change);
  told();
  for (const event of ['visibilitychange', 'pagehide']) window.addEventListener(event, write);
}
