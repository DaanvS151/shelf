/** Talking with the librarian: a few of your own books that listen, search and speak, and the words. */
import { BookUp, Box, Check, Globe, Heart, Keyboard, Mic, RotateCcw, Send, Undo2, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Named, Page } from "../api";
import type { Library } from "../data/library";
import type { Id } from "../data/types";
import { putOnList, takeOffList } from "../lib/listing";
import { inHand, toldIn, type Told } from "../lib/loans";
import { lineOf, type Note } from "../lib/noting";
import { nameOf, persona, personaOf } from "../lib/persona";
import { lendTo, putBack } from "../lib/placing";
import { go, reducedMotion } from "../lib/router";
import { canHear, useSpeaker, useWait, type Said, type Talk } from "../lib/talk";
import { useTalkBy } from "../lib/talkby";
import { canSpeak, onSound, settings, warmUp } from "../lib/voice";
import { wished, wishesIn } from "../lib/wishes";
import { copiesLine, howSure, Link, placeLine, statusLine } from "./Bits";
import { BookCover, Cover } from "./Cover";
import { Face, Host } from "./Faces";
import { Spine } from "./Spine";
import { toast } from "./Toasts";
import { sizeOf } from "../lib/geometry";

/** An answer came while they were somewhere else in the app: `to` is where they can read it. */
export const answeredAt = (to: string) => (said: Said[]) => {
  const names = [...new Set(said.map(({ who }) => personaOf(who).called))];
  toast(`${names.length > 1 ? "The book club" : names[0]} answered`, { news: to, action: { label: "Read it", run: () => go(to) } });
};

const LOW = 74;
const TALL = 132;

/** Upright books with a photographed spine; always the same ones, so they become familiar. */
function voices(library: Library, count: number) {
  const fit = [...library.items.values()].filter((i) => {
    if (!i.image || !i.copy || i.flat || i.far) return false;
    const [thick, tall] = sizeOf(i);
    return thick > 14 && thick < 46 && tall > 150;
  });
  const step = Math.max(1, Math.floor(fit.length / count));
  return Array.from(
    { length: Math.min(count, fit.length) },
    (_, n) => fit[n * step],
  );
}

/**
 * The row of books. Listening, they rise with your voice; thinking, a hand runs along the
 * spines; answering, they move with the words.
 */
function Books({
  library,
  talk,
  count,
  height,
}: {
  library: Library;
  talk: Talk;
  count: number;
  height: number;
}) {
  const books = useMemo(() => voices(library, count), [library, count]);
  const row = useRef<HTMLSpanElement>(null);
  const phase = useRef(talk.phase);
  phase.current = talk.phase;
  const { level } = talk;
  const size = height / LOW; // the movements grow with the books
  useEffect(() => {
    if (reducedMotion()) return;
    const still: { up: number; lean: number }[] = [];
    let frame = 0;
    let loud = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const t = now / 1000;
      const { children } = row.current ?? {};
      if (!children) return;
      loud += (level.current - loud) * 0.18;
      if (phase.current === "listening") level.current *= 0.965; // words arrive in bursts
      for (let n = 0; n < children.length; n++) {
        const wobble = Math.sin(t * (5.1 + (n % 4) * 1.3) + n * 1.9);
        let up = 0;
        let lean = 0;
        if (phase.current === "listening")
          up = 3 + 3 * Math.sin(t * 2.2 - n * 0.55) + loud * (9 + 9 * wobble);
        else if (phase.current === "answering")
          up = 7 + 8 * wobble * Math.sin(t * 3.1 + n * 0.4);
        else if (phase.current === "thinking") {
          const hand = ((t * 1.15) % 1.35) * (children.length + 1) - 1; // runs along the row
          const near = Math.max(0, 1 - Math.abs(hand - n) / 1.3);
          up = near * 13;
          lean = near * 5;
        }
        const s = (still[n] ??= { up: 0, lean: 0 });
        s.up += (up - s.up) * 0.22;
        s.lean += (lean - s.lean) * 0.22;
        (children[n] as HTMLElement).style.transform =
          `translateY(${-s.up * size}px) rotate(${s.lean}deg)`;
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [books, level, size]);
  return (
    <span className="voices" ref={row} aria-hidden>
      {books.map((item) => (
        <span key={item.id}>
          <Spine
            item={item}
            title=""
            scale={Math.min(height / sizeOf(item)[1], height / 205)}
            eager
          />
        </span>
      ))}
    </span>
  );
}

export function TalkButton({
  library,
  talk,
  count = 9,
  tall = false,
  onPress,
  idle,
}: {
  library: Library;
  talk: Talk;
  count?: number;
  tall?: boolean;
  /** Instead of listening at once. */
  onPress?: () => void;
  /** What it says before anything was asked. */
  idle?: string;
}) {
  const wait = useWait(talk);
  const label = {
    idle: talk.answer
      ? "Tap to ask more"
      : (idle ?? `Ask ${nameOf(persona.room)}`),
    listening: talk.heard ? "Tap to send" : "Listening. Tap to send.",
    thinking: `${wait.line}. Tap to stop.`,
    answering: settings.sound ? "Tap to interrupt" : "Tap to stop",
  }[talk.phase];
  const press = () =>
    onPress
      ? onPress()
      : talk.phase === "idle" || talk.phase === "answering"
      ? (talk.stop(), talk.listen())
      : talk.done();
  return (
    <button
      type="button"
      className={`talkbutton is-${talk.phase}${tall ? " talkbutton--tall" : ""}`}
      onClick={press}
    >
      <Books
        library={library}
        talk={talk}
        count={count}
        height={tall ? TALL : LOW}
      />
      <span className="talkbutton__label" aria-live="polite">
        {talk.phase === "idle" && (talk.answer ? <Mic aria-hidden /> : <Host room={persona.room} size={22} />)}
        {label}
      </span>
    </button>
  );
}

/** What somebody said, without the marks of a text file. */
export function Words({ text }: { text: string }) {
  return text
    .split(/\n{2,}/)
    .map((part, n) => <span key={n}>{part.replace(/\*\*?|__/g, "")}</span>);
}

/** The books and ornaments in an answer, and the spines nobody has confirmed, to tap. */
export function Mentioned({
  library,
  ids,
  things = [],
  copy,
  onPick,
}: {
  library: Library;
  ids: Id[];
  things?: Id[];
  /** The one in their hand: its own cover, not that of another copy. */
  copy?: Id;
  /** Instead of opening its page. */
  onPick?: (work: Id) => void;
}) {
  const books = ids.flatMap((id) => library.book(id) ?? []);
  const items = things.flatMap((id) => library.items.get(id) ?? []);
  const all = books.length + items.length;
  if (!all) return null;
  return (
    <ul className={`mentioned${all === 1 ? " is-one" : ""}`}>
      {items.map((item) => (
        <li key={item.id}>
          {item.kind === "prop" ? (
            <Link to={`/explore?item=${item.id}`} aria-label={`${item.label}: see it in 3D`}>
              <span className="mentioned__thing">
                <Box aria-hidden />
              </span>
              <span>
                <b>{item.label}</b>
                <small>{placeLine(item)}</small>
              </span>
            </Link>
          ) : (
            <Link to={`/item/${item.id}`}>
              <span className="mentioned__spine">
                <Spine item={item} title="" scale={Math.min(56 / sizeOf(item)[1], 40 / sizeOf(item)[0])} />
              </span>
              <span>
                <b>{library.titleOf(item)}</b>
                <small>{placeLine(item)}</small>
                {!item.copy && (item.label || item.question?.candidate) && <small>{howSure(item)}</small>}
              </span>
            </Link>
          )}
        </li>
      ))}
      {books.map((book) => {
        const place = book.places.find(Boolean);
        return (
          <li key={book.work.id}>
            <Link
              to={`/book/${book.work.id}`}
              onClick={
                onPick &&
                ((e) => (e.preventDefault(), onPick(book.work.id)))
              }
            >
              <BookCover book={book} width={38} copy={copy} />
              <span>
                <b>{book.work.title}</b>
                <small>
                  {book.copies.length > 1
                    ? copiesLine(book)
                    : statusLine(book.copies[0]) || (place ? placeLine(place) : "No place yet")}
                </small>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Books of theirs they said were lent, or have come back. Nothing is noted before they tap it. */
export function Loaned({ library, told, onPick }: { library: Library; told: Told[]; onPick?: (work: Id) => void }) {
  if (!told.length) return null;
  return (
    <ul className="wished">
      {told.map(({ book: id, copy, to, noted }) => {
        const book = library.book(id)!;
        const { title } = book.work;
        const place = library.placeOf(copy);
        return (
          <li key={copy.id}>
            <Link to={`/book/${id}?copy=${copy.id}`} className="wished__book" onClick={onPick && ((e) => (e.preventDefault(), onPick(id)))}>
              <BookCover book={book} width={34} copy={copy.id} />
              <span>
                <b>{title}</b>
                <small>{(!noted && statusLine(copy)) || (book.copies.length > 1 && place ? placeLine(place) : book.byline)}</small>
              </span>
            </Link>
            {noted ? (
              <span className="chip is-on">
                <Check aria-hidden /> {to ? `Lent to ${to}` : "It’s back"}
              </span>
            ) : (
              <button type="button" className="chip" aria-label={to ? `Lend ${title} to ${to}` : `${title} is back`} onClick={() => (to ? lendTo(copy, to) : putBack(library, copy))}>
                {to ? <BookUp aria-hidden /> : <Undo2 aria-hidden />} {to ? `Lend to ${to}` : "It’s back"}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Books in an answer that aren't in the house, each with a button that puts it on the wish list or takes it off. */
export function Wished({ library, wishes = [] }: { library: Library; wishes?: Named[] }) {
  if (!wishes.length) return null;
  return (
    <ul className="wished">
      {wishes.map((book) => {
        const { title, author } = book;
        const wish = wished(library, book);
        return (
          <li key={title}>
            <Cover title={title} author={author} width={34} />
            <span>
              <b>{title}</b>
              {author && <small>{author}</small>}
            </span>
            <button
              type="button"
              className={`chip${wish ? " is-on" : ""}`}
              aria-label={wish ? `Take ${title} off the wish list` : `Put ${title} on the wish list`}
              onClick={() => (wish ? takeOffList(wish) : putOnList(book))}
            >
              {wish ? <Check aria-hidden /> : <Heart aria-hidden />} Wish list
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const PAGES = 3;
/** The site of a page, as people say it. */
const siteOf = (url: string) => {
  try {
    const { protocol, hostname } = new URL(url);
    return /^https?:$/.test(protocol) ? hostname.replace(/^(?:(?:www|m|amp|[a-z]{2})\.)+(?=[^.]+\.)/, "") : "";
  } catch {
    return "";
  }
};

/** Where it was looked up: one page of each site. */
export function LookedUp({ pages }: { pages: Page[] }) {
  const sites = new Map(pages.filter(({ url }) => siteOf(url)).reverse().map((page) => [siteOf(page.url), page]));
  if (!sites.size) return null;
  return (
    <p className="lookedup">
      <Globe aria-hidden /> Looked up on{" "}
      {[...sites].reverse().slice(0, PAGES).map(([site, { url, title }]) => (
        <a key={site} href={url} target="_blank" rel="noopener noreferrer" title={title}>
          {site}
        </a>
      ))}
    </p>
  );
}

/** What they noted about you in this answer. It is saved already; Undo takes it back. */
export function Noted({ library, notes }: { library: Library; notes: Note[] }) {
  const lines = notes.flatMap((note) => lineOf(library, note) ?? []);
  if (!lines.length) return null;
  return (
    <div className="noted">
      <ul>
        {lines.map(({ key, state, text, to, undo }) => (
          <li key={key}>
            <span>
              {state}: <Link to={to}>{text}</Link>
            </span>
            {undo && (
              <button type="button" aria-label={`Undo: ${text}`} onClick={undo}>
                Undo
              </button>
            )}
          </li>
        ))}
      </ul>
      {notes.some(({ first }) => first) && <small>You can see and change this under Settings.</small>}
    </div>
  );
}

/** The last question, the answer, and the books it names. */
export function Answer({
  library,
  talk,
  onPick,
  waiting = false,
  history = false,
  starters,
}: {
  library: Library;
  talk: Talk;
  onPick?: (work: Id) => void;
  /** Nothing else on the screen shows that an answer is on its way. */
  waiting?: boolean;
  /** With everything that was said before it. */
  history?: boolean;
  /** What somebody could ask, for when nothing was asked yet. */
  starters?: string[];
}) {
  const speaker = useSpeaker();
  const wait = useWait(talk);
  const box = useRef<HTMLDivElement>(null);
  // While they ask the next thing, the last answer stays: they may be reading it.
  const listening = talk.phase === "listening";
  // What a paper figure said to them stays until they have said something back.
  const begun = talk.phase === "idle" && !talk.heard && !talk.past.at(-1)?.heard;
  const before = history ? talk.past : (listening && talk.heard) || begun ? talk.past.slice(-1) : [];
  const joined = history ? [] : talk.past.slice(talk.past.findLastIndex((e) => !e.joined) + 1); // the answer is for these as well
  const all = [...before, ...(before.length || listening ? [] : joined), history || listening && talk.heard ? talk : talk.shown].filter((e) => e.heard || e.said.length || e.trouble);
  const last = listening ? talk.past.at(-1) : talk.shown;
  // The last question goes to the top. It can only get there once there is enough of an answer under it.
  const shown = useRef(0);
  const newest = all.at(-1);
  const length = (newest?.said ?? []).reduce((n, turn) => n + turn.text.length, 0) + (newest?.trouble?.length ?? 0);
  useEffect(() => {
    const [there, question] = [box.current, box.current?.querySelector(":scope > :last-child")];
    if (!there || !question || shown.current === all.length) return;
    const away = () => question.getBoundingClientRect().top - there.getBoundingClientRect().top - 24;
    there.scrollTop += away();
    if (length && away() < 2) shown.current = all.length;
  }, [all.length, length]);
  if (!all.length) {
    if (!starters) return <div className="answer">{talk.ear && <p className="answer__heard" role="status">{talk.ear}</p>}</div>;
    const [{ key }] = persona.room;
    return (
      <div className="answer answer--start">
        <Face who={key} size={92} />
        {talk.ear && <p role="status">{talk.ear}</p>}
        <p className="answer__text">{listening ? "I’m listening. Ask me anything." : "What would you like to know?"}</p>
        <p className="answer__starters">
          {starters.map((question) => (
            <button key={question} type="button" className="chip" onClick={() => (talk.type(), void talk.ask(question, { aloud: true }))}>
              {question}
            </button>
          ))}
        </p>
      </div>
    );
  }
  const told = toldIn(library, talk.phase === "answering" ? [] : (last?.said ?? []), last);
  const lent = told.map(({ book }) => book);
  return (
    <>
      <div
        className="answer"
        ref={box}
        onPointerDown={() => (shown.current = all.length)} // they scroll themselves
        aria-live="polite"
        aria-busy={talk.phase === "thinking"}
      >
        {all.map(({ heard, said, trouble }, k) => (
          <div key={k} className="answer__one">
            {heard && <p className="answer__heard">{heard}</p>}
            {said.map((turn, n) =>
              persona.room.length > 1 || said.length > 1 ? (
                <div key={n} className="answer__turn">
                  <Face who={turn.who} size={34} speaking={speaker === turn.who} />
                  <p className="answer__text">
                    <span className="said__who">
                      <b>{personaOf(turn.who).called}</b>
                      {turn.to && (
                        <>
                          <span className="unseen">to {personaOf(turn.to).called}</span>
                          <Face who={turn.to} size={22} />
                        </>
                      )}
                    </span>
                    <Words text={turn.text} />
                  </p>
                </div>
              ) : (
                <p key={n} className="answer__text">
                  <Words text={turn.text} />
                </p>
              ),
            )}
            {waiting && k === all.length - 1 && (talk.phase === "thinking" || talk.doing) && (
              <p className="answer__wait">
                <i className="dots" aria-hidden />
                {wait.line}
              </p>
            )}
            {trouble && <p className="answer__trouble">{trouble}</p>}
            {trouble && heard && !said.length && k === all.length - 1 && talk.phase === "idle" && (
              <p>
                <button type="button" className="chip" onClick={() => talk.again()}>
                  <RotateCcw aria-hidden /> Ask again
                </button>
              </p>
            )}
          </div>
        ))}
        {talk.ear && <p className="answer__heard" role="status">{talk.ear}</p>}
      </div>
      <Mentioned library={library} ids={last?.said.flatMap((s) => s.books).filter((id) => !lent.includes(id)) ?? []} things={last?.said.flatMap((s) => s.things ?? [])} copy={inHand(library, last?.about)} onPick={onPick} />
      <Loaned library={library} told={told} onPick={onPick} />
      {last && <LookedUp pages={last.said.flatMap((s) => s.pages ?? [])} />}
      {last && <Noted library={library} notes={last.said.flatMap((s) => s.notes ?? [])} />}
      {last && talk.phase !== "answering" && <Wished library={library} wishes={wishesIn(library, last).flat()} />}
    </>
  );
}

/** For when talking isn't an option. */
export function TypeQuestion({
  talk,
  placeholder = "Type a question",
  onTyping,
}: {
  talk: Talk;
  placeholder?: string;
  /** Told when the field appears or goes, so the talk button can make room. */
  onTyping?: (typing: boolean) => void;
}) {
  const [typing, setTyping] = useState(!canHear() || talk.byHand || Boolean(talk.draft.current));
  const [text, setText] = useState(talk.draft.current);
  talk.draft.current = text;
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => onTyping?.(typing), [typing, onTyping]);
  if (!typing) {
    return (
      <button
        type="button"
        className="round"
        aria-label="Type a question"
        onClick={() => {
          // At once, or the first letters get lost.
          flushSync(() => (setTyping(true), setText(talk.type())));
          field.current?.focus();
        }}
      >
        <Keyboard />
      </button>
    );
  }
  return (
    <form
      className="typed"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        void talk.ask(text.trim());
        setText("");
        field.current?.blur();
      }}
    >
      {onTyping && canHear() && (
        <button type="button" className="round" aria-label="Talk instead" onClick={() => (setTyping(false), talk.stop(), talk.listen())}>
          <Mic />
        </button>
      )}
      <input
        ref={field}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label="Your question"
        enterKeyHint="send"
        autoComplete="off"
      />
      <button
        type="submit"
        className="round"
        aria-label="Ask"
        disabled={!text.trim()}
      >
        <Send />
      </button>
    </form>
  );
}

/** Whether answers are read aloud. In the chat (`talk`) that goes for a typed question too, and what was answered just now is read at once. */
export function SoundButton({ talk, named }: { talk?: Talk; /** With its name under it, where there is room. */ named?: boolean }) {
  const spoken = useTalkBy() === "voice" || !talk || (talk.aloud && !talk.typed && talk.phase !== "idle");
  const on = useSyncExternalStore(onSound, () => (spoken ? settings.sound : settings.reads));
  const turn = () => {
    if (!talk) return void (settings.sound = !on);
    if (on) {
      if (spoken) settings.sound = false;
      else settings.reads = false;
      return void toast("Replies are no longer read aloud");
    }
    if (!canSpeak()) return void toast("This app can’t read aloud. Open Shelf in Chrome or Brave to hear the replies.");
    warmUp();
    settings.reads = true;
    toast("Replies are read aloud");
    talk.read();
  };
  return (
    <button type="button" className={`round${named ? " round--named" : ""}`} aria-label="Read answers aloud" aria-pressed={on} onClick={turn}>
      {on ? <Volume2 /> : <VolumeX />}
      {named && <small aria-hidden>{on ? "Aloud" : "Silent"}</small>}
    </button>
  );
}
