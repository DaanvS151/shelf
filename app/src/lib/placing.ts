/** A copy goes back, or on another shelf: it is said where, and can be taken back. */
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { awayAgain, change, changeWithUndo } from '../data/store';
import type { Copy, Id } from '../data/types';
import { keep } from './keep';
import { askHowFar, saying } from './reading';
import { capital, theShelf } from './text';
import { roomName } from './view';

/** Off the shelf, most often to read it. */
export function takeOut(library: Library, copy: Copy) {
  void change({ kind: 'take_out', copy: copy.id });
  const mine = library.reading(copy.work);
  const reading = { label: "I'm reading it", run: () => void change({ kind: 'reading', work: copy.work, ...saying(mine, 'reading') }) };
  toast('Off the shelf', { also: mine?.status === 'reading' ? undefined : reading, action: { label: 'Undo', run: () => void change({ kind: 'put_back', copy: copy.id }) } });
}

export function putBack(library: Library, copy: Copy) {
  const undo = awayAgain(copy);
  void change({ kind: 'put_back', copy: copy.id });
  const title = library.works.get(copy.work)?.title;
  toast(library.placeOf(copy) ? `${title} is back on the shelf` : `${title} is back`, undo && { action: { label: 'Undo', run: () => void change(undo) } });
  askHowFar(library, copy);
}

/** "Moved to the 3rd shelf on the right", with the room when it went to another bookcase. */
export function movedTo(library: Library, copy: Copy, shelf: Id): string {
  const from = library.shelves.get(library.placeOf(copy)?.shelf ?? '')?.unit;
  const { shelf: { name }, unit } = library.shelves.get(shelf)!;
  const to = [theShelf(name) || unit.name, name && unit !== from && roomName(library, unit)].filter(Boolean).join(', ');
  return `${from ? 'Moved to' : 'Its place is now:'} ${to}${copy.status === 'lent' ? `. ${capital(copy.loan?.to ?? 'somebody')} still has it` : ''}`;
}

export function putOn(library: Library, copy: Copy, shelf: Id) {
  const text = movedTo(library, copy, shelf);
  const undo = changeWithUndo({ kind: 'move', copy: copy.id, shelf });
  toast(text, { action: { label: 'Undo', run: () => void undo() } });
}

const FEW = 5;
const kept = () => (keep.get('borrowers') ?? '').split('\n').filter(Boolean);

/** Who borrowed something last, on this phone, and who has a book of ours now. */
export const borrowers = (library: Library): string[] => [...new Set([...kept(), ...library.lent.map(({ copy }) => copy.loan?.to ?? '')])].filter(Boolean).slice(0, FEW);

export function lendTo(copy: Copy, to: string) {
  const before = keep.get('borrowers');
  void change({ kind: 'lend', copy: copy.id, to });
  keep.set('borrowers', [to, ...kept().filter((name) => name !== to)].slice(0, FEW).join('\n'));
  const undo = () => {
    keep.set('borrowers', before);
    void change(awayAgain(copy) ?? { kind: 'put_back', copy: copy.id });
  };
  toast(`Lent to ${to}`, { action: { label: 'Undo', run: undo } });
}

/** "1 lent out, 2 in the house": what is on the page of that name (LentScreen). Nothing when every book is in its place. */
export function awayLine(library: Library): string {
  const count = (status: Copy['status']) => library.data.copies.filter((c) => c.status === status).length;
  const parts: [number, string][] = [
    [library.aside.filter((c) => c.status === 'on_shelf').length, 'without a place'],
    [count('lent'), 'lent out'],
    [count('out'), 'in the house'],
    [count('missing'), 'not seen in the last scan'],
  ];
  return parts.flatMap(([n, what]) => (n ? `${n} ${what}` : [])).join(', ');
}
