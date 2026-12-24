/** The books nobody could settle: one at a time, with the photo, the spine, and a suggestion. Or those without a name, for whoever knows them. */
import { ArrowLeft, BookCopy, Check, Clock, MessageCircleQuestion, Undo2, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, Offline } from '../api';
import { Empty, Link } from '../components/Bits';
import { Cover } from '../components/Cover';
import { BookPicker, BookSearch, Closer } from '../components/Pickers';
import { PlacePhoto } from '../components/PlacePhoto';
import { SetSheet } from '../components/SetSheet';
import { Sheet } from '../components/Sheet';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import { change, sync } from '../data/store';
import type { Id, Item, Question } from '../data/types';
import { tick } from '../lib/hooks';
import { goBack } from '../lib/router';
import { drop, guessOf, inLine, lacking, leave, readOn, toName, type Step } from '../lib/round';
import { couldBe, isSame } from '../lib/same';
import { capital, plural } from '../lib/text';

export default function ReviewScreen({
  library,
  start,
  only,
  naming = false,
  shelf,
}: {
  library: Library;
  start?: Id;
  /** Those of one scan. */
  only?: Id[];
  /** All books without a name instead of what we ask about by ourselves; or those of one shelf. */
  naming?: boolean;
  shelf?: Id;
}) {
  // The list as it was when we sat down; answers come off it one by one.
  const [round] = useState(() => {
    const open = naming ? toName(library, shelf) : only ? library.data.items.filter((i) => i.question && only.includes(i.id)) : library.questions;
    const at = Math.max(0, open.findIndex((i) => i.id === start));
    return [...open.slice(at), ...open.slice(0, at)];
  });
  /** What was done with them, the last one at the end: that is what is taken back first. */
  const [steps, setSteps] = useState<Step[]>([]);
  const [changed, setChanged] = useState<Record<Id, Question>>({});
  /** The last answer was typed, so the next one will be too. */
  const [typing, setTyping] = useState(false);
  const settled = steps.filter((s) => !s.later);
  const later = steps.filter((s) => s.later);
  const answered = settled.flatMap((s) => [s.id, ...(s.with ?? [])]);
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

  /** One answer, or those of a whole set: they are taken back together. `dropped`: they don't know either. */
  const settle = (said: string, answers: [Id, () => Promise<unknown>][], dropped = false) => {
    tick();
    if (dropped) drop(answers[0][0]);
    const sent: Id[] = [];
    const undo = () => {
      if (!back()) return;
      sending.current = sending.current.then(async () => {
        for (const id of sent.reverse()) await change({ kind: 'reopen', item: id });
      });
    };
    let step: Step = { id: answers[0][0], with: answers.slice(1).map(([id]) => id), undo };
    let given = true;
    /** It is the next question again. */
    const back = () => {
      const was = given;
      given = false;
      if (dropped) drop(answers[0][0], true);
      setSteps((all) => all.filter((s) => s !== step));
      hush();
      return was;
    };
    setSteps((all) => [...all, step]);
    const hush = toast(said, { action: { label: 'Undo', run: step.undo } });
    const send = async () => {
      for (const [id, answer] of answers) {
        await answer();
        sent.push(id);
      }
    };
    sending.current = sending.current.then(send).catch((error) => {
      if (sent.length) {
        // What did arrive of a set stays done.
        const part: Step = { ...step, id: sent[0], with: sent.slice(1) };
        setSteps((all) => all.map((s) => (s === step ? part : s)));
        step = part;
      } else back();
      toast(error instanceof Offline ? 'No connection. What is not saved is back in the list.' : (error as Error).message, { bad: true });
    });
  };
  const putOff = (id: Id) => {
    if (naming) leave(id);
    const step: Step = { id, later: true, undo: () => (naming && leave(id, true), setSteps((all) => all.filter((s) => s !== step))) };
    setSteps((all) => [...all, step]);
  };
  const last = steps.at(-1);
  const previous =
    last &&
    (() => {
      last.undo();
      if (!last.later) toast('Your answer is undone');
    });

  // Along the books without a name the bar shows how far the whole library is, or this shelf: nobody does that in one go.
  const [before] = useState(() => (naming ? (shelf ? library.itemsOn(shelf) : library.data.items).filter((i) => i.kind === 'book' && i.copy).length : 0));
  const bar = <Bar done={before + round.length - (naming ? round.filter((i) => !answered.includes(i.id)) : queue).length} total={before + round.length} back={naming ? (shelf ? `/shelf/${shelf}` : '/') : '/scan'} onPrevious={previous} />;

  if (!item && naming) {
    const rest = later.length + (shelf ? toName(library).filter((i) => i.shelf !== shelf).length : 0);
    return (
      <main>
        {bar}
        <Empty title={later.length ? `${plural(later.length, 'book')} left for later` : round.length ? 'All done' : 'Every book has a name'}>
          {answered.length > 0 && <p>{plural(answered.length, 'answer')} saved.</p>}
          <p className="buttons">
            {later.length > 0 && (
              <button type="button" className="button" onClick={() => setSteps(settled)}>
                Go through {later.length === 1 ? 'it' : 'them'} again
              </button>
            )}
            {rest > later.length && (
              <Link className={`button${later.length ? ' button--soft' : ''}`} to="/review?all" replace>
                Go on with other shelves
              </Link>
            )}
            <Link className={`button${rest ? ' button--soft' : ''}`} to="/" replace>
              To the library
            </Link>
          </p>
        </Empty>
      </main>
    );
  }
  if (!item) {
    const others = library.questions.filter((i) => !steps.some((s) => s.id === i.id)).length;
    const checked = `${plural(settled.length, 'book')} checked.${later.length ? '' : ' Thank you.'}`;
    return (
      <main>
        {bar}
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
      {bar}
      {!item.question && !guessOf(library, item) ? (
        <NameCard
          key={item.id}
          library={library}
          item={item}
          done={answered}
          begin={typing}
          onSettle={(said, answers, typed) => (setTyping(typed), settle(said, answers))}
          onLater={() => (setTyping(false), putOff(item.id))}
        />
      ) : (
        <Card
          key={item.id}
          library={library}
          item={changed[item.id] ? { ...item, question: changed[item.id] } : item}
          onSettle={(said, answer, dropped) => settle(said, [[item.id, answer]], dropped)}
          naming={naming}
          onLater={() => putOff(item.id)}
          onChanged={(q) => setChanged((c) => ({ ...c, [item.id]: q }))}
        />
      )}
    </main>
  );
}

function Bar({ done, total, back, onPrevious }: { done: number; total: number; back: string; onPrevious?: () => void }) {
  return (
    <div className="topbar">
      <button type="button" className="round" aria-label="Back" onClick={() => goBack(back)}>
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

/** It seems to be a volume that is missing from a series: nobody asked about it before. */
const NOTHING_ASKED: Question = { options: [] };

interface CardProps {
  library: Library;
  item: Item;
  /** Among all books without a name; there it comes back at the end, without a suggestion. */
  naming: boolean;
  /** What to say about it, and how to send it. */
  onSettle: (said: string, answer: () => Promise<unknown>, dropped?: boolean) => void;
  onLater: () => void;
  onChanged: (question: Question) => void;
}

/** A book nobody has a suggestion for: the spine, and right under it where the title goes. */
function NameCard({
  library,
  item,
  done,
  begin,
  onSettle,
  onLater,
}: {
  library: Library;
  item: Item;
  /** What was answered in this round. */
  done: Id[];
  begin: boolean;
  onSettle: (said: string, answers: [Id, () => Promise<unknown>][], typed: boolean) => void;
  onLater: () => void;
}) {
  const [set, setSet] = useState(false);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const read = readOn(item);
  const options = useMemo(() => lacking(library, item), [library, item]);
  const unit = library.shelves.get(item.shelf)?.unit;
  return (
    <div className="review__card naming">
      <Closer item={item} title={item.label ?? '?'} />
      <div className="page">
        <h1 className="unseen">What is this book?</h1>
        <BookSearch quick begin={begin} start={read.title} by={read.author} options={options} library={library} onPick={(book) => onSettle(`Noted: ${book.title}`, [[item.id, () => api.accept(item.id, book.raw)]], true)} />
        {unit && <PlacePhoto item={item} unit={unit} alt={`Where it stands: ${item.where.shelf}`} />}
        <div className="review__foot">
          <p className="review__else">
            <button type="button" className="textlink" onClick={onLater}>
              <Clock aria-hidden /> Later
            </button>
            <button type="button" className="textlink" onClick={() => setSet(true)}>
              <BookCopy aria-hidden /> Part of a set
            </button>
            <button type="button" className="textlink" onClick={() => onSettle('Not a book', [[item.id, () => api.notABook(item.id)]], false)}>
              <X aria-hidden /> Not a book
            </button>
          </p>
        </div>
      </div>
      {set && (
        <SetSheet
          library={library}
          item={item}
          done={done}
          onClose={() => setSet(false)}
          onName={(title, volumes) => {
            setSet(false);
            onSettle(
              volumes.length > 1 ? `${plural(volumes.length, 'book')} named: ${title}` : `Noted: ${title}`,
              volumes.map(({ item: id, book }) => [id, () => api.accept(id, book)]),
              false,
            );
          }}
        />
      )}
    </div>
  );
}

function Card({ library, item, naming, onSettle, onLater, onChanged }: CardProps) {
  const question = item.question ?? NOTHING_ASKED;
  const guess = guessOf(library, item);
  const ours = item.copy ? library.bookOf(item) : undefined; // it stood here before, and now it was read in another way
  const [picking, setPicking] = useState(false);
  const [hinting, setHinting] = useState(false);
  // Every question starts at the top. With braces: scrollTo gives a promise in new browsers, and React would call it.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const readable = !item.question && item.label ? `${item.far ? 'The photo is blurred. I think it says' : 'The spine says'} “${item.label}”.` : '';
  const why = readable || (question.why && `${question.why.replace(/[.\s]+$/, '')}.`);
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
            <Cover title={guess.title} author={guess.authors?.[0]} url={guess.coverUrl} colour={item.colour} width={72} />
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
          {item.question && (
            <button type="button" className="textlink" onClick={() => setHinting(true)}>
              <MessageCircleQuestion aria-hidden /> Give a hint
            </button>
          )}
        </div>
        <div className="review__foot">
          <div className="review__answers">
            {guess && (
              <button type="button" className="button review__yes" onClick={() => onSettle(ours ? `Still ${guess.title}` : `Noted: ${guess.title}`, () => api.accept(item.id, item.question ? undefined : guess.raw))}>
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
            {item.question && (
              <button type="button" className="textlink" onClick={() => onSettle(naming ? "I won't suggest this again" : "I won't ask about this one again", () => api.skip(item.id), true)}>
                I don't know either
              </button>
            )}
          </p>
        </div>
      </div>
      {picking && (
        <BookPicker
          title="Which book is it?"
          item={item}
          library={library}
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

