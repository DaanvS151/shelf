/** Choosing who looks after the books: one of them, or a book club. */
import { Check, Play, Square } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';
import { Link, Section, TopBar } from '../components/Bits';
import { Faces } from '../components/Faces';
import { toast } from '../components/Toasts';
import { ago, forgetBonds, useBonds } from '../lib/bonds';
import { MOST, nameOf, personaOf, persona, PERSONAS, portrait, type Persona } from '../lib/persona';
import { beneath, goBack } from '../lib/router';
import { notes, useNotes } from '../lib/slips';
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
    if (!there && room.length === MOST) return toast(`A book club can have ${MOST} people at most. Remove somebody first.`);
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
          <button type="button" aria-pressed={!many} onClick={() => many && choose([persona.alone])}>
            One librarian
          </button>
          <button type="button" aria-pressed={many} onClick={() => !many && choose(persona.club)}>
            A book club
          </button>
        </div>
        <p className="hint">
          {many
            ? 'You ask a question, and whoever has something to say says it. Tap somebody to add or remove them.'
            : 'They all know your books. Each has their own opinions and their own way of talking.'}
        </p>
        {many && <Between room={room} />}
        <Section title="Characters from novels">{people(PERSONAS.filter((p) => p.from))}</Section>
        <Section title="Made for this library">{people(PERSONAS.filter((p) => !p.from))}</Section>
        <label className="switch">
          <span>
            <b>Notes in books</b>
            Now and then a librarian leaves a note in one of your books. When you talk about a book, a note of that conversation is kept in it too.
          </span>
          <input type="checkbox" role="switch" checked={useNotes()} onChange={(e) => (notes.on = e.target.checked)} />
        </label>
      </div>
      <div className="librarians__go">
        {many && (
          <p>
            <Faces room={room} size={34} most={MOST} />
            <span>
              {room.length} of {MOST}
            </span>
          </p>
        )}
        <Link
          className="button"
          to={about ? `/ask?about=${encodeURIComponent(about)}` : '/ask'}
          onClick={(e) => {
            // They came from the talk: on with that one, so back leads to where it was opened from.
            if (beneath() !== 'ask') return;
            e.preventDefault();
            goBack('/ask');
          }}
        >
          {!many && <Faces room={room} size={30} />}
          Talk to {nameOf(room)}
        </Link>
      </div>
    </main>
  );
}

/** What has happened between those who are in the club: it came out of the talks, and they know it the next time. */
function Between({ room }: { room: Persona[] }) {
  const here = useBonds().filter(({ who }) => who.every((key) => room.some((p) => p.key === key))).slice(0, 3);
  if (!here.length) return null;
  return (
    <Section title="What they remember">
      <ul className="bonds">
        {here.map(({ who, what, at, book }) => (
          <li key={`${at}${what}`}>
            <Faces room={who.map(personaOf)} size={34} />
            <p>
              {what}
              <small>
                {ago(at)}
                {book && `, about ${book}`}
              </small>
            </p>
          </li>
        ))}
      </ul>
      <button type="button" className="chip" onClick={() => toast('They have forgotten it', { action: { label: 'Undo', run: forgetBonds() } })}>
        Let them forget it
      </button>
    </Section>
  );
}
