/**
 * Slips of paper in books: the strip that sticks out, and the whole slip once somebody has pulled it
 * out. When they come out is in lib/slips.ts.
 */
import { BookOpen, MessageCircle, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Id, Slip } from '../data/types';
import { handOf } from '../lib/hands';
import { personaOf } from '../lib/persona';
import { address, go, reducedMotion, useCover } from '../lib/router';
import { asTalk, slipsIn, useNotes } from '../lib/slips';
import { beginTalk } from '../lib/talk';
import { PaperFigure, SEAT, sits } from './PaperFigure';
import { showIn, toast } from './Toasts';

// ------------------------------------------------------------------------------ pulling out

let pulled: { id: Id; from?: DOMRect } | undefined;
const listeners = new Set<() => void>();
const listen = (tell: () => void) => (listeners.add(tell), () => void listeners.delete(tell));
const hold = (next: typeof pulled) => {
  pulled = next;
  listeners.forEach((tell) => tell());
};
/** Pulls a slip out of its book. `from` is where it stuck out. */
export const pull = (slip: Slip, from?: Element) => hold({ id: slip.id, from: from?.getBoundingClientRect() });
const usePulled = () => useSyncExternalStore(listen, () => pulled);

/** Words on paper, in somebody's own hand. */
export function Written({ who, text, className = '' }: { who: string; text: string; className?: string }) {
  const { script, ink, size, space } = handOf(who);
  return (
    <span className={`hand hand--${script} ${className}`} style={{ '--script': size, color: ink, letterSpacing: space && `${space}em` } as CSSProperties}>
      {text}
    </span>
  );
}

const label = (slip: Slip) => (slip.talk ? 'A note from your conversation about this book' : `A note from ${personaOf(slip.who).called}`);

/** What sticks out of a book on its shelf; `lies` when the book does. */
export function SlipOut({ slip, lies, room }: { slip: Slip; lies?: boolean; /** How much of the book there is to stick out of, in pixels. */ room: number }) {
  const held = usePulled()?.id === slip.id;
  const paper = useRef<HTMLElement>(null);
  return (
    <button
      type="button"
      className={`slipout${lies ? ' slipout--lies' : ''}${held ? ' is-held' : ''}`}
      aria-label={label(slip)}
      onClick={() => pull(slip, paper.current ?? undefined)}
      style={{ '--wide': `${Math.min(17, Math.max(8, room * 0.7))}px` } as CSSProperties}
    >
      <span>
        <i ref={paper} />
      </span>
    </button>
  );
}

/** On the page of a book: the slips lie in it, half out. */
export function SlipsInBook({ library, copy }: { library: Library; copy?: Id }) {
  useNotes();
  const held = usePulled()?.id;
  return slipsIn(library, copy).map((slip, n) => (
    <button key={slip.id} type="button" className={`slipin${held === slip.id ? ' is-held' : ''}`} style={{ '--n': n } as CSSProperties} aria-label={label(slip)} onClick={(e) => pull(slip, e.currentTarget.firstElementChild!)}>
      <span>
        <Written who={slip.who} text={slip.text} />
      </span>
    </button>
  ));
}

// ---------------------------------------------------------------------------- in your hands

const BACK = 280;

/** The slip somebody has in their hands, over whatever screen they are on. */
export function SlipInHand({ library }: { library: Library }) {
  const at = usePulled();
  const slip = at && library.data.slips?.find((s) => s.id === at.id);
  const copy = slip && library.copies.get(slip.copy);
  return at && slip && copy ? <Paper key={slip.id} slip={slip} work={copy.work} title={library.works.get(copy.work)?.title ?? ''} from={at.from} /> : null;
}

const day = (date: string) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });

function Paper({ slip, work, title, from }: { slip: Slip; work: Id; title: string; from?: DOMRect }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [leaves, setLeaves] = useState<'back' | 'away'>();
  const read = () => slip.state === 'waiting' || slip.state === 'out' ? void change({ kind: 'slip', slip: slip.id, state: 'read' }) : undefined;

  // It comes out of the place where it stuck out, and goes back in there.
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.scrollTop = 0; // it went to the first button, and the words come first
    const release = showIn(el);
    const box = paper.current!.getBoundingClientRect();
    if (from) {
      paper.current!.style.setProperty('--from-x', `${from.x + from.width / 2 - (box.x + box.width / 2)}px`);
      paper.current!.style.setProperty('--from-y', `${from.y + from.height / 2 - (box.y + box.height / 2)}px`);
    }
    el.classList.add('is-here');
    return () => {
      release();
      el.close();
    };
  }, [from]);
  useEffect(() => {
    if (!leaves) return;
    const gone = setTimeout(() => hold(undefined), reducedMotion() ? 0 : BACK);
    return () => clearTimeout(gone);
  }, [leaves]);

  const back = () => {
    if (leaves) return;
    read();
    setLeaves('back');
  };
  useCover(true, back);
  const throwAway = () => {
    void change({ kind: 'slip', slip: slip.id, state: 'away' });
    setLeaves('away');
    toast('Note deleted', { action: { label: 'Undo', run: () => void change({ kind: 'slip', slip: slip.id, state: 'read' }) } });
  };
  const about = `book:${work}`;
  const talk = () => {
    read();
    beginTalk(asTalk(slip, about));
    hold(undefined);
    go(`/ask?about=${encodeURIComponent(about)}`);
  };
  const book = () => {
    read();
    hold(undefined);
    go(`/book/${work}?copy=${slip.copy}`);
  };
  const seated = sits(slip.who);
  return (
    <dialog
      ref={dialog}
      className={`inhand${leaves ? ` inhand--${leaves}` : ''}`}
      aria-label={`${label(slip)}, in ${title}`}
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => !(e.target as Element).closest('.inhand__paper, button') && back()}
    >
      <div className="inhand__stage">
        <div className="inhand__paper" ref={paper}>
          <PaperFigure who={slip.who} pose={seated ? 'sit' : 'rest'} height={FIGURE} className="inhand__writer" facing="left" style={{ bottom: `calc(100% - ${seated ? FIGURE * (1 - SEAT) : 3}px)` }} />
          <div className={`inhand__sheet${slip.text.length > LONG ? ' inhand__sheet--long' : ''}`}>
            {seated && <i className="inhand__legs" style={{ height: FIGURE * (1 - SEAT) - 10 }} />}
            <p>
              <Written who={slip.who} text={slip.text} />
            </p>
            <p className="inhand__name">
              <Written who={slip.who} text={personaOf(slip.who).called} />
            </p>
            {slip.under && (
              <div className="inhand__under">
                <PaperFigure who={slip.under.who} pose="show" height={112} />
                <p>
                  <Written who={slip.under.who} text={slip.under.text} />
                  <Written who={slip.under.who} text={personaOf(slip.under.who).called} className="inhand__name" />
                </p>
              </div>
            )}
          </div>
        </div>
        <p className="inhand__from">
          {slip.talk ? `From a conversation about ${title}${slip.made ? `, ${day(slip.made)}` : ''}` : title}
        </p>
        <div className="inhand__do">
          <button type="button" className="button" onClick={talk}>
            <MessageCircle aria-hidden />
            {slip.talk ? 'Open the conversation' : 'Write back'}
          </button>
          {address() !== `/book/${work}` && (
            <button type="button" className="round" aria-label={`To the book, ${title}`} onClick={book}>
              <BookOpen />
            </button>
          )}
          <button type="button" className="round" aria-label="Delete this note" onClick={throwAway}>
            <Trash2 />
          </button>
        </div>
      </div>
    </dialog>
  );
}

const FIGURE = 168;
const LONG = 130; // characters; more is written a little smaller
