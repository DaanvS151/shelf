/** A copy goes back, or on another shelf: it is said where, and can be taken back. */
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { awayAgain, change, changeWithUndo } from '../data/store';
import type { Copy, Id } from '../data/types';
import { keep } from './keep';
import { capital, theShelf } from './text';
import { roomName } from './view';

export function putBack(library: Library, copy: Copy) {
  const undo = awayAgain(copy);
  void change({ kind: 'put_back', copy: copy.id });
  const title = library.works.get(copy.work)?.title;
  toast(library.placeOf(copy) ? `${title} is back on the shelf` : `${title} is back`, undo && { action: { label: 'Undo', run: () => void change(undo) } });
}

/** "Moved to the 3rd shelf on the right", with the room when it went to another bookcase. */
export function movedTo(library: Library, copy: Copy, shelf: Id): string {
  const from = library.shelves.get(library.placeOf(copy)?.shelf ?? '')?.unit;
  const { shelf: { name }, unit } = library.shelves.get(shelf)!;
  const to = [theShelf(name) || unit.name, name && unit !== from && roomName(library, unit)].filter(Boolean).join(', ');
  return `${from ? 'Moved to' : 'It has its place now:'} ${to}${copy.status === 'lent' ? `. ${capital(copy.loan?.to ?? 'somebody')} still has it` : ''}`;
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
    void change({ kind: copy.status === 'out' ? 'take_out' : 'put_back', copy: copy.id });
  };
  toast(`Lent to ${to}`, { action: { label: 'Undo', run: undo } });
}
