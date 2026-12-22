/** Changes made on an older library, for a newer one. */
import type { Copy, Id, Item, Snapshot } from '../data/types';
import { isWhole, type Changes } from './changes';
import { match } from './lay';
import { sameAuthors, sameBook, seriesKey } from './match';
import type { Table } from './shelf';

/**
 * What was added in the preview may be in the library itself by now, because the same photos were
 * given to the app at home. Then the book of the library stays, and what was done with ours in the
 * meantime is done with that one: lent out, rated, a note.
 */
export function joined(changes: Changes, base: Snapshot): Changes {
  const lists = { ...changes.lists };
  const { authors = {}, works = {}, series = {}, copies = {}, items = {} } = lists;
  const added = <T>(list: Table, known: { id: Id }[]) => {
    const ids = new Set(known.map((e) => e.id));
    return Object.entries(list).flatMap(([id, e]) => (isWhole(id, e) && !ids.has(id) ? [e as unknown as T] : []));
  };
  /** What the library calls the things that have another name here. */
  const theirs = new Map<Id, Id>();

  for (const a of added<Snapshot['authors'][number]>(authors, base.authors)) {
    const same = base.authors.find((b) => (sameAuthors([a.name], [b.name]) ?? 0) > 0.95);
    if (same) theirs.set(a.id, same.id);
  }
  const names = new Map([...base.authors, ...added<Snapshot['authors'][number]>(authors, base.authors)].map((a) => [a.id, a.name]));
  const by = (work: Snapshot['works'][number]) => (work.authors ?? []).flatMap((a) => names.get(a) ?? []);
  for (const work of added<Snapshot['works'][number]>(works, base.works)) {
    let score = 0.86;
    for (const other of base.works) {
      const s = sameBook({ title: work.title, authors: by(work) }, other.title, by(other), other.subtitle);
      if (s >= score) [score] = [s, theirs.set(work.id, other.id)];
    }
  }
  for (const s of added<Snapshot['series'][number]>(series, base.series)) {
    const same = base.series.find((b) => seriesKey(b.name) === seriesKey(s.name));
    if (same) theirs.set(s.id, same.id);
  }

  const placed = added<Item>(items, base.items);
  const shelfOf = (copy: Id, all: Item[]) => all.find((i) => i.copy === copy)?.shelf;
  const taken = new Set<Id>();
  const given: Table = {};
  for (const copy of added<Copy>(copies, base.copies)) {
    const work = theirs.get(copy.work) ?? copy.work;
    // Of a book that the library had all along, only a copy that came later can be this one.
    const all = base.copies.filter((c) => c.work === work && !taken.has(c.id) && (work !== copy.work || (c.added ?? '') > (copy.added ?? '')));
    const same = all.find((c) => shelfOf(c.id, base.items) === shelfOf(copy.id, placed)) ?? all[0];
    if (!same) continue;
    taken.add(same.id);
    theirs.set(copy.id, same.id);
    const away = copy.status === 'lent' || copy.status === 'out';
    given[same.id] = { ...(away && { status: copy.status, loan: copy.loan ?? null }), ...(copy.notes && { notes: copy.notes }) };
  }
  // It stands where the library says. The same goes for a spine nobody could read, and for an ornament.
  const there = base.items.filter((i) => items[i.id] !== null);
  const known = placed.filter((i) => (i.copy ? shelfOf(theirs.get(i.copy) ?? '', base.items) : there.some((o) => o.shelf === i.shelf && o.box && i.box && match(o.box, i.box) >= 0.5)));

  const gone = new Set([...theirs.keys(), ...known.map((i) => i.id)]);
  const without = (list: Table) => Object.fromEntries(Object.entries(list).filter(([id]) => !gone.has(id)));
  const volumes = Object.fromEntries(
    added<Snapshot['series'][number]>(series, base.series).flatMap((s) => {
      const id = theirs.get(s.id);
      const change = series[id ?? ''] as { volumes?: unknown[] } | undefined;
      return id ? [[id, { ...change, volumes: [...(change?.volumes ?? []), ...s.volumes] }]] : [];
    }),
  );
  Object.assign(lists, {
    authors: without(authors),
    works: without(works),
    series: { ...without(series), ...volumes },
    copies: { ...without(copies), ...given },
    items: without(items),
  });
  // Those names are everywhere: in the ratings, the wish list, the history, the reports of scans.
  const text = JSON.stringify({ ...changes, lists, scans: changes.scans.map((s) => ({ ...s, undo: undefined })) }); // an older library can't be brought back
  return JSON.parse(text.replace(/(?:[a-z]+\d*-)?[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => theirs.get(id) ?? id)) as Changes;
}
