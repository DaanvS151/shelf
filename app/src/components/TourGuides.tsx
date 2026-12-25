/** Two paper librarians on the edge of the screen, who show you a book on your own shelves and disagree about it (lib/tour.ts). */
import { ArrowRight, ChevronLeft, MessageCircle, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Library } from '../data/library';
import type { Unit } from '../data/types';
import type { Pose } from '../lib/figures';
import { personaOf, PERSONAS, portrait } from '../lib/persona';
import { backwards, begin, end, further, goOn, guides, shown, wait, type Going } from '../lib/tour';
import { canSpeak, hush, onSound, Reader, settings, warmUp } from '../lib/voice';
import { PaperFigure } from './PaperFigure';

const REST = 700; // ms between what one of them says and the next line, read aloud

const names = (who: readonly string[]) => who.map((key) => personaOf(key).called).join(' and ');

export function TourGuides({ library, unit, room, going, onStop, onJoin, onOther }: {
  library: Library;
  unit: Unit;
  /** What they are taken past. */
  room: string;
  going: Going;
  onStop: () => void;
  /** They want to say something about it themselves. */
  onJoin: () => void;
  /** Another room with enough books, for after this one. */
  onOther?: { name: string; go: () => void };
}) {
  const { tour, planning, trouble } = going;
  const [chosen, setChosen] = useState<[string, string]>(() => planning ?? guides());
  const [choosing, setChoosing] = useState(false);
  const reads = useSyncExternalStore(onSound, () => settings.reads);
  const who = tour?.who ?? planning ?? chosen;
  const { stop, turn } = tour ? shown(tour) : {};
  const [waits, setWaits] = useState(false); // they asked for a line that isn't there yet
  const next = Boolean(stop && tour && tour.line + 1 < stop.said.length);
  const atEnd = Boolean(stop?.whole && !next);

  useEffect(() => {
    if (tour && !tour.over) void goOn(library);
    return wait;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // As soon as the line is there that they asked for.
  useEffect(() => {
    if (!waits || !(next || stop?.whole)) return;
    setWaits(false);
    if (next || reads) further(library);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waits, next, stop?.whole]);
  const on = () => {
    hush();
    if (!further(library)) setWaits(true);
  };

  // Read aloud, it goes on by itself.
  const goes = useRef(on);
  goes.current = on;
  const text = turn?.text;
  useEffect(() => {
    if (!reads || !turn || tour?.over || trouble) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const reader = new Reader(personaOf(turn.who));
    reader.upTo(turn.text);
    void reader.finish().then(() => gone || (timer = setTimeout(() => goes.current(), REST)));
    return () => {
      gone = true;
      clearTimeout(timer);
      hush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reads, text, tour?.at, tour?.over, trouble]);

  const begun = Boolean(tour || planning);
  const speaker = tour?.over || trouble || !turn ? undefined : turn.who;
  const pose = (key: string): Pose => (speaker === key ? 'show' : planning ? 'read' : 'rest');
  const start = (two: [string, string]) => {
    warmUp();
    setChoosing(false);
    void begin(library, unit, two);
  };

  if (choosing) return <Two chosen={chosen} onPick={setChosen} onDone={() => setChoosing(false)} />;
  const waiting = begun && !trouble && !tour?.over && (!turn || waits);
  return (
    <section className="tour" aria-label="A tour of your shelves">
      <div className="tour__stage" aria-hidden>
        {who.map((key, n) => (
          <PaperFigure key={key} who={key} pose={pose(key)} height={tour ? 118 : 140} facing={n ? 'left' : 'right'} className={speaker === key ? 'is-speaking' : ''} />
        ))}
      </div>
      <div className={`tour__card${begun && !tour?.over ? ' tour__card--going' : ''}`} data-side={speaker ? who.indexOf(speaker) : undefined}>
        {!begun ? (
          <>
            <h2>A tour of {room}</h2>
            <p>{names(who)} show you six of your books. They disagree about every one of them.</p>
          </>
        ) : trouble ? (
          <p role="alert">{trouble}</p>
        ) : tour?.over ? (
          <p>That was the last one. Whose side were you on?</p>
        ) : !turn ? (
          <p role="status" className="tour__waits">
            {planning ? `${names(who)} are choosing the books` : `${personaOf(stop!.first).called} takes it off the shelf`}
            <Dots />
          </p>
        ) : (
          <div role="status">
            <b>{personaOf(turn.who).called}</b>
            <p>
              {turn.text}
              {waits && <Dots />}
            </p>
          </div>
        )}
      </div>
      <div className="tour__do">
        {!begun ? (
          <>
            <button type="button" className="button button--soft" onClick={() => setChoosing(true)}>
              Two others
            </button>
            <Aloud reads={reads} />
            <button type="button" className="button" onClick={() => start(chosen)}>
              Start
            </button>
          </>
        ) : trouble ? (
          <>
            <button type="button" className="button button--soft" onClick={() => (setChosen(who as [string, string]), end())}>
              Two others
            </button>
            <button type="button" className="button" onClick={() => (tour ? void goOn(library) : start(planning!))}>
              <RotateCcw aria-hidden /> Try again
            </button>
          </>
        ) : tour?.over ? (
          <>
            <button type="button" className="round" aria-label="Back to the last book" onClick={backwards}>
              <ChevronLeft />
            </button>
            <button type="button" className="button button--soft" onClick={onJoin}>
              Tell them
            </button>
            <button type="button" className="button" onClick={() => (end(), onOther ? onOther.go() : onStop())}>
              {onOther ? onOther.name : 'Done'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="round" aria-label="Back" disabled={!tour || (!tour.at && !tour.line)} onClick={() => (hush(), backwards())}>
              <ChevronLeft />
            </button>
            <Aloud reads={reads} />
            <button type="button" className="round" aria-label={`Say something to ${names(who)}`} disabled={!turn} onClick={onJoin}>
              <MessageCircle />
            </button>
            {tour && (
              <span className="tour__at" aria-label={`Book ${tour.at + 1} of ${tour.stops.length}`}>
                {tour.at + 1}/{tour.stops.length}
              </span>
            )}
            <button type="button" className="button" disabled={waiting} onClick={on}>
              {atEnd ? (tour!.at + 1 < tour!.stops.length ? 'Next book' : 'Finish') : 'Next'} <ArrowRight aria-hidden />
            </button>
          </>
        )}
      </div>
      <button type="button" className="round tour__close" aria-label="Leave the tour" onClick={onStop}>
        <X />
      </button>
    </section>
  );
}

const Dots = () => (
  <span className="tour__dots" aria-hidden>
    <i />
    <i />
    <i />
  </span>
);

const Aloud = ({ reads }: { reads: boolean }) =>
  canSpeak() && (
    <button type="button" className="round" aria-label="Read aloud" aria-pressed={reads} onClick={() => (warmUp(), (settings.reads = !reads))}>
      {reads ? <Volume2 /> : <VolumeX />}
    </button>
  );

/** Who show you round: tapping a third one lets the first of the two go. */
function Two({ chosen, onPick, onDone }: { chosen: [string, string]; onPick: (two: [string, string]) => void; onDone: () => void }) {
  return (
    <section className="rivals tour__two" aria-label="Who show you round?">
      <p>
        Choose two
        <button type="button" className="button button--light" onClick={onDone}>
          Done
        </button>
      </p>
      <ul>
        {PERSONAS.filter((p) => p.key !== 'plain').map((p) => (
          <li key={p.key}>
            <button type="button" aria-pressed={chosen.includes(p.key)} onClick={() => chosen.includes(p.key) || onPick([chosen[1], p.key])}>
              <img src={portrait(p.key, true)} alt="" />
              <b>{p.called}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
