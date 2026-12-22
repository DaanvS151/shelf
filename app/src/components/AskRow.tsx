/** The way to the librarian from a screen, taking along what the screen is about. */
import { ChevronRight } from 'lucide-react';
import { nameOf, persona } from '../lib/persona';
import { Link } from './Bits';
import { Faces } from './Faces';

export function AskRow({ about, children = 'about it' }: { about: string; children?: string }) {
  return (
    <Link className="askrow" to={`/ask?about=${encodeURIComponent(about)}`}>
      <Faces room={persona.room} size={40} />
      <span>
        Ask {nameOf(persona.room)} {children}
      </span>
      <ChevronRight aria-hidden />
    </Link>
  );
}
