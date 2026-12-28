/**
 * What was looked up with the lens or typed, as the real server keeps it (backend services/looks.py): with the
 * account of whoever is looking, and on this phone. Each has a document of its own and its photo another
 * one, so two phones never write in the same place, and the list comes without the photos.
 */
import type { LookedUp, Verdict } from '../api';
import { local } from '../data/local';
import type { Id } from '../data/types';
import { account, shrunk, soon } from './changes';
import { keepPicture } from './packs';
import { Refusal } from './shelf';

interface Kept {
  id: Id;
  at: string;
  isbn?: string;
  books: Verdict[];
  /** The photo very small, as text. */
  thumb?: string;
  /** It has a photo. */
  photo?: boolean;
  /** The account has it. */
  sent?: true;
}

const LIST = 'lists/looks';
const PHOTOS = 'lists/look-photos';
const MOST = 300; // photos in the account, some 90,000 characters each; older ones keep the small one
const AGAIN = 10 * 60_000; // the same book once more within this time is the same question
const [THUMB, PHOTO] = [160, 800]; // pixels

let reading: Promise<Map<Id, Kept>> | undefined;
const gone = new Set<Id>();
const here = () =>
  (reading ??= (async () => new Map(((await soon(local.all<Kept>('look:').catch(() => []), 1500)) ?? []).map((look) => [look.id, look])))());
/** The last one first, also of two within the same millisecond. */
const latest = (all: Map<Id, Kept>) => [...all.values()].reverse().sort((a, b) => b.at.localeCompare(a.at));
const picture = (text: string) => new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], { type: 'image/webp' });
const titles = (books: Verdict[]) => books.map((b) => b.title).sort().join('\n');

function put(all: Map<Id, Kept>, look: Kept) {
  all.set(look.id, look);
  void local.set(`look:${look.id}`, look);
}

function drop(all: Map<Id, Kept>, id: Id) {
  gone.add(id);
  all.delete(id);
  void local.remove(`look:${id}`);
  void local.remove(`lookphoto:${id}`);
}

const sending = new Set<Id>();
async function send(all: Map<Id, Kept>, { sent: _, ...look }: Kept) {
  if (sending.has(look.id)) return;
  sending.add(look.id);
  try {
    const mine = await account();
    if (!mine) return;
    const photo = look.photo && (await local.get<string>(`lookphoto:${look.id}`));
    if (photo) await mine.write(`${PHOTOS}/${look.id}`, { text: photo });
    await mine.write(`${LIST}/${look.id}`, look);
    if (gone.has(look.id)) await Promise.all([LIST, PHOTOS].map((where) => mine.remove(`${where}/${look.id}`)));
    else put(all, { ...look, sent: true });
  } catch {
    /* it goes along with the next list */
  } finally {
    sending.delete(look.id);
  }
}

export async function keep(books: Verdict[], isbn?: string, photo?: Blob) {
  const all = await here();
  const [before] = latest(all);
  if (before && titles(before.books) === titles(books) && Date.now() - Date.parse(before.at) < AGAIN) {
    if (!photo && !isbn) return; // typed after it was seen: the photo says more
    void forget(before.id).catch(() => undefined);
  }
  const look: Kept = { id: crypto.randomUUID(), at: new Date().toISOString(), isbn, books };
  const made = photo && (await Promise.all([shrunk(photo, THUMB), shrunk(photo, PHOTO)]).catch(() => undefined));
  if (made) {
    [look.thumb, look.photo] = [made[0], true];
    await soon(local.set(`lookphoto:${look.id}`, made[1]), 1500);
  }
  put(all, look);
  void send(all, look);
}

/** The book that was found behind this number before. The latest answer counts: when the first one was wrong, they photographed the front after it. */
export async function behind(isbn: string): Promise<Verdict | undefined> {
  const look = latest(await here()).find((l) => l.isbn === isbn);
  return look?.books.length === 1 ? look.books[0] : undefined;
}

/** The latest first. What another phone looked up is there too, and what it deleted isn't. */
export async function told(): Promise<LookedUp[]> {
  const all = await here();
  const known = [...all.values()].filter((look) => look.sent).map((look) => look.id);
  const mine = await soon(account().catch(() => undefined), 5000);
  const there = await soon(mine?.list(LIST).catch(() => undefined) ?? Promise.resolve(undefined), 8000);
  if (mine && there) {
    const ids = new Set(there.docs.map(([id]) => id));
    for (const [id, doc] of there.docs) if (!all.has(id) && !gone.has(id)) put(all, { ...(doc as unknown as Kept), id, sent: true });
    if (there.sure) known.filter((id) => !ids.has(id)).forEach((id) => drop(all, id));
    for (const look of all.values()) if (!look.sent) void send(all, look);
    for (const look of latest(all).slice(MOST)) {
      if (!look.photo || !look.sent) continue;
      put(all, { ...look, photo: false, sent: undefined }); // it is written again without
      void mine.remove(`${PHOTOS}/${look.id}`).catch(() => undefined);
      void local.remove(`lookphoto:${look.id}`);
    }
  }
  return latest(all).map(({ id, at, isbn, books, thumb }) => {
    const name = thumb && `look/${id}`;
    if (name && !shown.has(id)) {
      shown.add(id);
      keepPicture(name, picture(thumb), false);
    }
    return { id, at, isbn, books, photo: name || undefined };
  });
}
const shown = new Set<Id>();

/** The photo as large as it was kept. */
export async function photoOf(id: Id): Promise<Blob> {
  const look = (await here()).get(id);
  const text = (await local.get<string>(`lookphoto:${id}`)) ?? (look?.photo ? (await (await account())?.read<{ text: string }>(`${PHOTOS}/${id}`))?.text : undefined) ?? look?.thumb;
  if (!text) throw new Refusal('That photo isn’t kept any more.');
  return picture(text);
}

/** One of them, or all. */
export async function forget(id?: Id) {
  const all = await here();
  const ids = id ? [id] : [...all.keys()];
  if (ids.some((one) => all.get(one)?.sent)) {
    const mine = await account().catch(() => undefined);
    try {
      if (!mine) throw new Error('No account');
      await Promise.all(ids.flatMap((one) => [mine.remove(`${LIST}/${one}`), mine.remove(`${PHOTOS}/${one}`)]));
    } catch {
      throw new Refusal('I couldn’t reach your account, so it’s still in your history. Try again in a moment.');
    }
  }
  ids.forEach((one) => drop(all, one));
}
