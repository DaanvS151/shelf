/** What stands over a genre's room: also while the code of the room itself (GenreRoom) is still on its way. */
import { ArrowLeft } from 'lucide-react';
import { stepBack } from '../lib/router';
import '../styles/genreroom.css';

export function RoomTop({ name, line }: { name: string; line: string }) {
  return (
    <header className="genreroom__top">
      <button type="button" aria-label="Back" onClick={() => stepBack('/genres')}>
        <ArrowLeft />
      </button>
      <div>
        <h1>{name}</h1>
        <p>{line}</p>
      </div>
    </header>
  );
}
