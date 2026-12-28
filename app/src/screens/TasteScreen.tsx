/** "Tell your librarian what you like": a few kinds of books, then your own books one by one, and what they make of it. */
import { ArrowLeft, Bookmark, Check, Heart, ThumbsDown, Undo2, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from '../components/Bits';
import { Cover } from '../components/Cover';
import { Host } from '../components/Faces';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { useStore } from '../data/store';
import { missed } from '../lib/diary';
import { tick, useSize } from '../lib/hooks';
import { kindsHere, type Kind } from '../lib/kinds';
import { callMe, MEMORY_LENGTH } from '../lib/memory';
import { nameOf, personaOf, useRoom } from '../lib/persona';
import { go, goBack, note as noteAddress } from '../lib/router';
import { answer, decide, deck, hear, isEnough, marksOf, noteKinds, PLENTY, round, save, standing, tellThem, undo, type Answer, type Card, type Told } from '../lib/taste';
import { plural } from '../lib/text';

const at = (step: 'kinds' | 'books' | 'end') => `/taste?step=${step}`;

export default function TasteScreen({ library, step }: { library: Library; step: string | null }) {
  const now = step ?? (round().begun ? 'books' : 'kinds');
  if (now === 'end') return <End library={library} />;
  return now === 'books' ? <Books library={library} /> : <Kinds library={library} />;
}

function Bar({ title, under, children }: { title: string; under?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={() => goBack('/')}>
        <ArrowLeft />
      </button>
      <div className="topbar__title" role="status">
        <b>{title}</b>
        {under && <p>{under}</p>}
      </div>
      {children}
    </div>
  );
}

/* --------------------------------------------------------------------- kinds of books */

const SAID = { like: 'you like it', not: 'not for you' };

function Kinds({ library }: { library: Library }) {
  const room = useRoom();
  const [, look] = useState(0);
  const { kinds, own } = round();
  const here = useMemo(() => kindsHere(library), [library]);
  const [text, setText] = useState(own);
  const [unnamed] = useState(() => library.data.people.some((p) => p.id === library.data.me && !p.name));
  const name = useRef('');
  // Also when somebody leaves halfway: what was tapped here isn't lost.
  useEffect(() => () => void (noteKinds(), callMe(name.current)), []);

  const tap = ({ key }: Kind) => {
    tick();
    const { [key]: was, ...others } = round().kinds;
    save({ kinds: was === 'not' ? others : { ...others, [key]: was ? 'not' : 'like' } });
    look((n) => n + 1);
  };
  const on = () => {
    const refused = noteKinds();
    if (refused) return void toast(refused, { bad: true });
    noteAddress(at('kinds')); // back leads here, and not to where the round had come
    save({ begun: true });
    go(at('books'));
  };
  return (
    <main className="taste">
      <Bar title="" />
      <div className="page taste__page">
        <header>
          <h1>{tellThem(room)}</h1>
          {here.length > 0 && <p className="lead">Tap once for what you like, and twice for what isn’t for you.</p>}
        </header>
        <div className="kinds" data-quick>
          {here.map((kind) => {
            const how = kinds[kind.key];
            return (
              <button key={kind.key} type="button" data-how={how} aria-label={how ? `${kind.name}: ${SAID[how]}` : kind.name} onClick={() => tap(kind)}>
                {how && (how === 'like' ? <Heart aria-hidden /> : <ThumbsDown aria-hidden />)}
                {kind.name}
              </button>
            );
          })}
        </div>
        <label className="taste__own">
          <b>{here.length ? 'Anything else?' : 'What do you like to read?'}</b>
          <textarea
            rows={2}
            maxLength={MEMORY_LENGTH}
            placeholder="For example: I like dystopian science fiction"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              save({ own: e.target.value });
            }}
          />
        </label>
        {unnamed && (
          <label className="taste__own">
            <b>What is your name?</b>
            <input onChange={(e) => (name.current = e.target.value)} autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" maxLength={60} />
          </label>
        )}
        <div className="taste__on">
          <button type="button" className="button" onClick={on}>
            On to your books
          </button>
        </div>
      </div>
    </main>
  );
}

/* --------------------------------------------------------------------------- the books */

const ANSWERS: { did: Answer; one: string; all: string; icon: LucideIcon }[] = [
  { did: 'read', one: 'Read it', all: 'Read them all', icon: Check },
  { did: 'loved', one: 'Loved it', all: 'Loved them all', icon: Heart },
  { did: 'no', one: 'Not for me', all: 'Not for me', icon: ThumbsDown },
  { did: 'want', one: 'Want to read', all: 'Want to read', icon: Bookmark },
];
const SEEN = 250; // ms that a card has to be there before a tap is about it: the second half of a double tap was for the one before
const AHEAD = 3; // cards that are there already, the one in front included

function Books({ library }: { library: Library }) {
  // The order as it was at the first tap. Until then it follows the library: that may still be coming in.
  const [queue, setQueue] = useState<Card[]>();
  const settled = Boolean(queue);
  const fresh = useMemo(() => (settled ? [] : deck(library)), [library, settled]);
  const [gone, setGone] = useState<{ card: Card; did: string }>();
  const cards = queue ?? fresh;
  const card = cards.at(0);
  const { count, steps } = round();

  const end = () => {
    const { done } = round();
    save({ done: done || round().count >= PLENTY || !card });
    go(at('end'));
  };
  const shown = useRef(0);
  useEffect(() => void (shown.current = performance.now()), [card?.key]);
  const say = (did: Answer | 'skip' | 'split', tap: MouseEvent) => {
    if (!card || tap.timeStamp < shown.current + SEEN) return;
    tick();
    const rest = cards.slice(1);
    const next = did === 'split' ? [...card.books.map((id) => ({ key: id, books: [id] })), ...rest] : rest;
    answer(card, did, next[0]);
    setGone(did === 'split' ? undefined : { card, did });
    setQueue(next);
    if (next.length) return;
    save({ done: true });
    go(at('end'), { replace: true });
  };
  const back = () => {
    const before = undo(library);
    if (!before) return;
    tick();
    setGone(undefined);
    setQueue([before, ...cards.filter((c) => !c.books.some((id) => before.books.includes(id)))]);
  };

  if (!card) return <End library={library} />;
  const several = Boolean(card.series);
  return (
    <main className="taste taste--books">
      <Bar title={count ? `${plural(count, 'book')} so far` : 'What did you think of it?'} under={count >= PLENTY ? 'That is plenty to go on' : undefined}>
        {steps.length > 0 && (
          <button type="button" className="taste__undo" onClick={back}>
            <Undo2 aria-hidden /> Undo
          </button>
        )}
      </Bar>
      <Pile library={library} gone={gone} cards={cards.slice(0, AHEAD)} />
      <div className="taste__foot" data-quick>
        <div className="taste__answers">
          {ANSWERS.map(({ did, one, all, icon: Icon }) => (
            <button key={did} type="button" className={`taste__answer is-${did}`} onClick={(tap) => say(did, tap)}>
              <Icon aria-hidden /> {several ? all : one}
            </button>
          ))}
        </div>
        <div className="taste__else">
          <button type="button" onClick={end}>
            That’s enough for now
          </button>
          {several && (
            <button type="button" onClick={(tap) => say('split', tap)}>
              One by one
            </button>
          )}
          <button type="button" onClick={(tap) => say('skip', tap)}>
            Skip
          </button>
        </div>
      </div>
    </main>
  );
}

const WORDS = 92; // px, for the title and the writer under the front

/** The book you are asked about. The next ones lie ready behind it, out of sight, so there is nothing to wait for. */
function Pile({ library, gone, cards }: { library: Library; gone?: { card: Card; did: string }; cards: Card[] }) {
  const [box, size] = useSize<HTMLDivElement>();
  const width = Math.round(Math.max(96, Math.min(size.width * 0.66, ((size.height - WORDS) * 2) / 3, 320)));
  const left = gone && ANSWERS.find((a) => a.did === gone.did);
  return (
    <div className="pile" ref={box}>
      {[...(gone ? [gone.card] : []), ...cards].map((card) => {
        const state = card === gone?.card ? 'gone' : card === cards[0] ? 'now' : 'next';
        return (
          <article key={card.key} className={`pile__card is-${state}`} inert={state !== 'now'}>
            {size.height > 0 && <Fronts library={library} card={card} width={width} />}
            {state === 'gone' && left && (
              <span className={`pile__mark is-${left.did}`} aria-hidden>
                <left.icon />
              </span>
            )}
            <div className="pile__words">
              <h1>{card.series ?? library.book(card.books[0])?.work.title}</h1>
              <p>{[card.series && plural(card.books.length, 'book'), library.book(card.books[0])?.byline].filter(Boolean).join(' · ')}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** The front of the book, or the first three of a series, one behind the other. */
function Fronts({ library, card, width }: { library: Library; card: Card; width: number }) {
  const books = card.books.slice(0, 3).flatMap((id) => library.book(id) ?? []);
  const each = books.length > 1 ? Math.round(width * 0.82) : width;
  return (
    <div className={`fronts${books.length > 1 ? ' fronts--several' : ''}`} style={{ width, height: width * 1.5 }}>
      {books.map((book) => (
        <Cover key={book.work.id} title={book.work.title} author={book.byline} image={book.copies.find((c) => c.front)?.front ?? book.work.cover} colour={book.places.find(Boolean)?.colour} width={each} ahead />
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------------------- the end */

function End({ library }: { library: Library }) {
  const room = useRoom();
  const { online } = useStore();
  const { count, told: before } = round();
  const enough = isEnough(library);
  const [who] = useState(() => room[count % room.length].key);
  const [told, setTold] = useState<Told | undefined>(before);
  const [waiting, setWaiting] = useState(enough && online && before?.marks !== marksOf(library));
  const more = useMemo(() => deck(library).length, [library]);
  useEffect(() => {
    if (!waiting) return;
    let left = false;
    // Without an answer the round is just as complete, so nothing is said about it.
    hear(who)
      .catch(missed('what a librarian makes of it'))
      .then((now) => !left && (setTold(now), setWaiting(false)));
    return () => void (left = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const teller = personaOf(told?.who ?? who);
  return (
    <main className="taste">
      <Bar title="" />
      <div className="page taste__page">
        <header>
          <h1>{count ? 'Thank you' : 'No books this time'}</h1>
          <p className="lead">
            {count
              ? `You said something about ${plural(count, 'book')}. ${room.length > 1 ? 'The book club' : room[0].key === 'plain' ? 'The librarian' : room[0].name} will think of it when you ask what to read.`
              : 'You can do this whenever you like. It is under Settings, in What they know about you.'}
          </p>
        </header>
        {(waiting || told) && (
          <section className="telling" aria-busy={waiting}>
            <Host room={[teller]} size={54} />
            {waiting ? (
              <p className="telling__wait">{teller.called} is looking at what you said</p>
            ) : (
              told && (
                <div className="telling__said">
                  <b>{teller.called}</b>
                  <p>{told.say}</p>
                </div>
              )
            )}
          </section>
        )}
        {!waiting && told && told.remember.length > 0 && <Remember told={standing(told, library)} onChange={setTold} />}
        <div className="taste__on taste__next">
          <Link className="button" to={`/ask?q=${encodeURIComponent('What should I read next?')}`}>
            Ask {nameOf(room)} what to read next
          </Link>
          {more > 0 && (
            <Link className="button button--soft" to={at('books')}>
              {count ? 'More books' : 'Back to the books'}
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

/** What they would like to remember. Nothing is, until you say Keep. */
function Remember({ told, onChange }: { told: Told; onChange: (told: Told) => void }) {
  const say = (n: number, keep: boolean) => {
    tick();
    try {
      onChange(decide(told, n, keep));
    } catch (error) {
      toast((error as Error).message, { bad: true });
    }
  };
  return (
    <section className="facts">
      <h2>May we remember this about you?</h2>
      <ul>
        {told.remember.map(({ text, kept }, n) => (
          <li key={text}>
            <span className={kept === 'no' ? 'is-no' : undefined}>{text}</span>
            <span className="facts__say" role="group" aria-label={text}>
              <button type="button" aria-pressed={Boolean(kept && kept !== 'no')} onClick={() => say(n, true)}>
                Keep
              </button>
              <button type="button" aria-pressed={kept === 'no'} onClick={() => say(n, false)}>
                No
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
