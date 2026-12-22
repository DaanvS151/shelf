/** Choosing who looks after the books: one of them, or a book club. */
import { Check, MessagesSquare, Play, Square } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link, Section, TopBar } from '../components/Bits';
import { toast } from '../components/Toasts';
import { MOST, nameOf, persona, PERSONAS, portrait, type Persona } from '../lib/persona';
import { hush, introduce, warmUp } from '../lib/voice';

/** What somebody says is there to be read along, also when it starts below the screen. */
const inView = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

export default function LibrariansScreen({ about }: { /** What they were talking about, to go on with it. */ about?: string }) {
  const [room, setRoom] = useState(persona.room);
  const many = room.length > 1;
  const [playing, setPlaying] = useState<string>();
  useEffect(() => hush, []);

  const choose = (people: Persona[]) => {
    persona.choose(...people.map((p) => p.key));
    setRoom(people);
  };
  const pick = (p: Persona) => {
    if (!many) return choose([p]);
    const there = room.includes(p);
    if (there && room.length === 2) return toast('A book club needs at least two');
    if (!there && room.length === MOST) return toast(`${MOST} is a full table. Send somebody home first.`);
    choose(there ? room.filter((r) => r !== p) : [...room, p]);
  };
  const play = async (p: Persona) => {
    hush();
    if (playing === p.key) return setPlaying(undefined);
    warmUp();
    setPlaying(p.key);
    await introduce(p);
    setPlaying((now) => (now === p.key ? undefined : now));
  };

  const people = (list: Persona[]) => (
    <ul className="cast">
      {list.map((p) => {
        const chosen = room.includes(p);
        return (
          <li key={p.key} className={chosen ? 'is-chosen' : ''} style={{ '--cloth': p.cloth } as CSSProperties}>
            <button type="button" aria-pressed={chosen} onClick={() => pick(p)}>
              <span className="cast__art">
                <img src={portrait(p.key)} width={600} height={600} alt="" loading="lazy" />
                {chosen && <Check aria-hidden />}
              </span>
              <b>{p.name}</b>
              {p.from && <small>{p.from}</small>}
              {playing === p.key ? <q ref={inView}>{p.sample}</q> : <span>{p.line}</span>}
            </button>
            <button type="button" className="round cast__hear" aria-label={playing === p.key ? 'Stop' : `Hear ${p.name}`} onClick={() => void play(p)}>
              {playing === p.key ? <Square /> : <Play />}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className="librarians">
      <header className="librarians__head">
        <img src={portrait('room')} alt="" width={1200} height={680} />
        <TopBar back="/more" />
        <h1>Who looks after your books?</h1>
      </header>
      <div className="page">
        <div className="choice" role="group" aria-label="How many">
          <button type="button" aria-pressed={!many} onClick={() => many && choose([room[0]])}>
            One librarian
          </button>
          <button type="button" aria-pressed={many} onClick={() => !many && choose(persona.club)}>
            A book club
          </button>
        </div>
        <p className="hint">
          {many
            ? 'They sit together, and whoever has something to say says it. Tap to add somebody or send them home.'
            : 'They all know the same books. They only differ in what they make of them.'}
        </p>
        <Section title="Out of a book">{people(PERSONAS.filter((p) => p.from))}</Section>
        <Section title="Made for this library">{people(PERSONAS.filter((p) => !p.from))}</Section>
      </div>
      <div className="librarians__go">
        <Link className="button" to={about ? `/ask?about=${encodeURIComponent(about)}` : '/ask'}>
          <MessagesSquare aria-hidden />
          Talk to {nameOf(room)}
        </Link>
      </div>
    </main>
  );
}
