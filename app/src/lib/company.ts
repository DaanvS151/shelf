/** Choosing who answers: one librarian, or who is in the book club. */
import { toast } from '../components/Toasts';
import { MOST, persona, useRoom, type Persona } from './persona';

export function useCompany() {
  const room = useRoom();
  const many = room.length > 1;
  const choose = (people: Persona[]) => persona.choose(...people.map((p) => p.key));
  const pick = (p: Persona) => {
    if (!many) return choose([p]);
    const there = room.includes(p);
    if (there && room.length === 2) return toast('A book club needs at least two');
    if (!there && room.length === MOST) return toast(`A book club can have ${MOST} people at most. Remove somebody first.`);
    choose(there ? room.filter((r) => r !== p) : [...room, p]);
  };
  return { room, many, pick, club: () => !many && choose(persona.club), alone: () => many && choose([persona.alone]) };
}
