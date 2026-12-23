/** The librarians' portraits, small. */
import type { Persona } from '../lib/persona';
import { portrait } from '../lib/persona';

export function Face({ who, size = 38, speaking = false }: { who: string; size?: number; speaking?: boolean }) {
  return <img className={`face${speaking ? ' is-speaking' : ''}`} src={portrait(who, true)} width={size} height={size} alt="" draggable={false} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />;
}

/** One face, or a few that overlap. */
export function Faces({ room, size = 38, most = 3 }: { room: Persona[]; size?: number; most?: number }) {
  return (
    <span className="faces" aria-hidden>
      {room.slice(0, most).map((p) => (
        <Face key={p.key} who={p.key} size={size} />
      ))}
    </span>
  );
}

/** Who answers, as one picture: the librarian, or the emblem of the book club. */
export const Host = ({ room, size = 38 }: { room: Persona[]; size?: number }) => (
  <span className={`host${room.length > 1 ? ' host--club' : ''}`} aria-hidden>
    <Face who={room.length > 1 ? 'club' : room[0].key} size={size} />
  </span>
);
