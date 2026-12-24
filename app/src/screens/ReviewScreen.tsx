/** The books nobody could settle: one at a time, with the photo, the spine, and a suggestion. */
import { ArrowLeft, Check, MessageCircleQuestion, Undo2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, Offline } from '../api';
import { Empty, Link } from '../components/Bits';
import { Cover } from '../components/Cover';
import { BookPicker } from '../components/Pickers';
import { PlacePhoto } from '../components/PlacePhoto';
import { Sheet } from '../components/Sheet';
import { Spine } from '../components/Spine';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { change, sync } from '../data/store';
import type { Id, Item, Question } from '../data/types';
import { tick, useSize } from '../lib/hooks';
import { goBack } from '../lib/router';
import { inLine, type Step } from '../lib/round';
import { couldBe, isSame } from '../lib/same';
import { capital, plural } from '../lib/text';
import { sizeOf } from '../lib/geometry';

export default function ReviewScreen({ library, start, only }: { library: Library; start?: Id; /** Those of one scan. */ only?: Id[] }) {
  // The list as it was when we sat down; answers come off it one by one.
  const [round] = useState(() => {
    const open = only ? library.questions.filter((i) => only.includes(i.id)) : library.questions;
    const at = Math.max(0, open.findIndex((i) => i.id === start));
    return [...open.slice(at), ...open.slice(0, at)];
  });
  /** What was done with them, the last one at the end: that is what is taken back first. */
  const [steps, setSteps] = useState<Step[]>([]);
  const [changed, setChanged] = useState<Record<Id, Question>>({});
  const settled = steps.filter((s) => !s.later);
  const later = steps.filter((s) => s.later);
  const queue = inLine(round, steps);
  const item = queue[0];

  // The library is fetched again once the answers stop coming.
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sending = useRef<Promise<unknown>>(Promise.resolve()); // one after another, or an Undo could be there before its answer
  const fetchAgain = useRef(() => void sending.current.then(sync));
  useEffect(() => {
    if (!settled.length) return;
    clearTimeout(waiting.current);
    waiting.current = setTimeout(fetchAgain.current, item ? 2500 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, item?.id]);
  useEffect(() => fetchAgain.current, []);

  const settle = (id: Id, said: string, answer: () => Promise<unknown>) => {
    tick();
    const step: Step = {
      id,
      undo: () => {
        if (!back()) return;
        sending.current = sending.current.then(() => change({ kind: 'reopen', item: id }));
      },
    };
    let given = true;
    /** It is the next question again. */
    const back = () => {
      const was = given;
      given = false;
      setSteps((all) => all.filter((s) => s !== step));
      hush();
      return was;
    };
    setSteps((all) => [...all, step]);
    const hush = toast(said, { action: { label: 'Undo', run: step.undo } });
    sending.current = sending.current.then(answer).catch((error) => {
      back();
      toast(error instanceof Offline ? 'No connection. This one is back in the list.' : (error as Error).message, { bad: true });
    });
  };
  const putOff = (id: Id) => {
    const step: Step = { id, later: true, undo: () => setSteps((all) => all.filter((s) => s !== step)) };
    setSteps((all) => [...all, step]);
  };
  const last = steps.at(-1);
  const previous =
    last &&
    (() => {
      last.undo();
      if (!last.later) toast('Your answer is undone');
    });

  if (!item) {
    const others = library.questions.filter((i) => !steps.some((s) => s.id === i.id)).length;
    const checked = `${plural(settled.length, 'book')} checked.${later.length ? '' : ' Thank you.'}`;
    return (
      <main>
        <Bar done={round.length} total={round.length} onPrevious={previous} />
        <Empty title={later.length ? `${plural(later.length, 'book')} left for later` : round.length ? 'All done' : 'No books to check'}>
          <p>{settled.length ? `${checked} ` : ''}
            {later.length ? `You find ${later.length === 1 ? 'it' : 'them'} again under Scan, My shelves.` : round.length ? '' : 'I have no questions about your books at the moment.'}</p>
          <p className="buttons">
            {later.length > 0 && (
              <button type="button" className="button" onClick={() => setSteps(settled)}>
                Check {later.length === 1 ? 'it' : 'them'} now
              </button>
            )}
            {others > 0 && (
              <Link className={`button${later.length ? ' button--soft' : ''}`} to="/review" replace>
                {plural(others, 'more book')} to check
              </Link>
            )}
            <Link className={`button${others || later.length ? ' button--soft' : ''}`} to="/" replace>
              To the library
            </Link>
            {!others && !later.length && library.unread.length > 0 && (
              <Link className="button button--soft" to="/scan" replace>
                Scan more shelves
              </Link>
            )}
          </p>
        </Empty>
      </main>
    );
  }
  return (
    <main className="review">
      <Bar done={steps.length} total={round.length} onPrevious={previous} />
      <Card
        key={item.id}
        library={library}
        item={changed[item.id] ? { ...item, question: changed[item.id] } : item}
        onSettle={(said, answer) => settle(item.id, said, answer)}
        onLater={() => putOff(item.id)}
        onChanged={(q) => setChanged((c) => ({ ...c, [item.id]: q }))}
      />
    </main>
  );
}

function Bar({ done, total, onPrevious }: { done: number; total: number; onPrevious?: () => void }) {
  return (
    <div className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={() => goBack('/scan')}>
        <ArrowLeft />
      </button>
      <progress value={done} max={Math.max(1, total)} aria-label={`${done} of ${total}`} />
      <span className="topbar__count">{total > done ? `${total - done} to go` : ''}</span>
      {onPrevious && (
        <button type="button" className="round" aria-label="Previous question" onClick={onPrevious}>
          <Undo2 />
        </button>
      )}
    </div>
  );
}

interface CardProps {
  library: Library;
  item: Item;
  /** What to say about it, and how to send it. */
  onSettle: (said: string, answer: () => Promise<unknown>) => void;
  onLater: () => void;
  onChanged: (question: Question) => void;
}

function Card({ library, item, onSettle, onLater, onChanged }: CardProps) {
  const question = item.question!;
  const guess = question.candidate;
  const ours = item.copy ? library.bookOf(item) : undefined; // it stood here before, and now it was read in another way
  const [picking, setPicking] = useState(false);
  const [hinting, setHinting] = useState(false);
  // Every question starts at the top. With braces: scrollTo gives a promise in new browsers, and React would call it.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const why = question.why && `${question.why.replace(/[.\s]+$/, '')}.`;
  const unit = library.units.get(item.where.unit) ?? library.shelves.get(item.shelf)?.unit;
  const options = useMemo(
    () => (question.options ?? []).filter((o) => (o.title !== guess?.title || o.authors?.[0] !== guess?.authors?.[0]) && couldBe(o, item.label)),
    [question, guess, item.label],
  );
  return (
    <div className="review__card">
      {unit && <PlacePhoto item={item} unit={unit} alt={`Where it stands: ${item.where.shelf}`} />}
      <Closer item={item} title={guess?.title ?? '?'} />
      <div className="page">
        {guess ? (
          <section className="guess">
            <Cover title={guess.title} author={guess.authors?.[0]} url={guess.coverUrl} colour={item.colour} width={84} />
            <div>
              <h1>{ours ? `Is this still ${guess.title}?` : guess.title}</h1>
              <p>{[guess.authors?.join(' & '), guess.year].filter(Boolean).join(' · ')}</p>
              {guess.contents && guess.contents.length > 1 && <p className="hint">With {guess.contents.join(', ')}</p>}
            </div>
          </section>
        ) : (
          <h1>What is this book?</h1>
        )}
        <div className="review__why">
          {why && (
            <>
              {!ours && <h2>{guess ? 'Why I think so' : 'What I could see'}</h2>}
              <p>{why}</p>
            </>
          )}
          <button type="button" className="textlink" onClick={() => setHinting(true)}>
            <MessageCircleQuestion aria-hidden /> Give a hint
          </button>
        </div>
        <div className="review__foot">
          <div className="review__answers">
            {guess && (
              <button type="button" className="button review__yes" onClick={() => onSettle(ours ? `Still ${guess.title}` : `Noted: ${guess.title}`, () => api.accept(item.id))}>
                <Check aria-hidden /> {ours ? 'Yes, still that one' : "Yes, that's it"}
              </button>
            )}
            <button type="button" className={`button ${guess ? 'button--soft' : ''}`} onClick={() => setPicking(true)}>
              {guess ? 'Another book' : 'Find it'}
            </button>
            <button type="button" className="button button--soft" onClick={() => onSettle('Not a book', () => api.notABook(item.id))}>
              Not a book
            </button>
          </div>
          <p className="review__else">
            <button type="button" className="textlink" onClick={onLater}>
              Later
            </button>
            <button type="button" className="textlink" onClick={() => onSettle("I won't ask about this one again", () => api.skip(item.id))}>
              I don't know either
            </button>
          </p>
        </div>
      </div>
      {picking && (
        <BookPicker
          title="Which book is it?"
          options={options}
          onClose={() => setPicking(false)}
          onPick={(book) => {
            setPicking(false);
            onSettle(`Noted: ${book.title}`, () => api.accept(item.id, book.raw));
          }}
        />
      )}
      {hinting && (
        <HintSheet
          item={item}
          onClose={() => setHinting(false)}
          onSolved={(news) => {
            setHinting(false);
            onSettle(news, () => Promise.resolve()); // the server has done it already
          }}
          onChanged={(q) => {
            setHinting(false);
            onChanged(q);
          }}
        />
      )}
    </div>
  );
}

/** The spine lying down and as large as the screen allows, so nobody has to tilt their head. */
function Closer({ item, title }: { item: Item; title: string }) {
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [thick, long] = sizeOf(item);
  const scale = Math.min((width - 36) / long, Math.min(132, innerHeight * 0.13) / thick);
  if (!item.image) return null;
  return (
    <div className="wall closer" ref={ref}>
      {width > 0 && <Spine item={item} title={title} scale={scale} lying eager />}
    </div>
  );
}

function HintSheet({ item, onClose, onSolved, onChanged }: { item: Item; onClose: () => void; onSolved: (news: string) => void; onChanged: (question: Question) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const answer = await api.hint(item.id, text.trim());
      if (answer.copy) return onSolved(`Found it: ${answer.title ?? 'a book'}`);
      if (answer.prop) return onSolved(`Not a book: ${answer.prop}`);
      if (answer.question) {
        const [now, before] = [answer.question.candidate, item.question?.candidate];
        toast(!now ? "I still can't tell" : before && isSame(now, before) ? `I still think it is ${now.title}` : 'Another suggestion');
        return onChanged(answer.question);
      }
      onClose();
    } catch (error) {
      toast(error instanceof Offline ? 'No connection' : (error as Error).message, { bad: true });
    }
    setBusy(false);
  };
  return (
    <Sheet title="What do you know about it?" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <p className="hint">{capital('anything helps: the author, the language, what it is about, or a book it belongs with.')}</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} aria-label="Hint" data-first placeholder="It's a cookbook, in Dutch I think" />
        <button type="submit" className="button" disabled={busy || text.trim().length < 2}>
          {busy ? 'Looking again' : 'Look again'}
        </button>
      </form>
    </Sheet>
  );
}

