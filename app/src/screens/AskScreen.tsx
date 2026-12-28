/** Talking with the librarian as a chat. In the book club whoever has something to say joins in. */
import { ArrowDown, ArrowLeft, ArrowUp, Camera, ChevronDown, Heart, Keyboard, MessagesSquare, Mic, RotateCcw, Square, SquarePen, Users, X } from 'lucide-react';
import { Fragment, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { Link } from '../components/Bits';
import { PhotoButton } from '../components/Camera';
import { BookCover } from '../components/Cover';
import { ClubRoom } from '../components/ClubRoom';
import { Company } from '../components/Company';
import { Face, Faces, Host } from '../components/Faces';
import { Written } from '../components/Slips';
import { answeredAt, Loaned, LookedUp, Mentioned, Noted, SoundButton, TalkButton, Wished, Words } from '../components/Talker';
import type { Library } from '../data/library';
import type { Id } from '../data/types';
import { keep } from '../lib/keep';
import { toldIn } from '../lib/loans';
import { nameOf, persona, personaOf, portrait, useRoom, type Persona } from '../lib/persona';
import { cameBack, go, goBack, reducedMotion, useCover, useTabAgain } from '../lib/router';
import { onScreen, subject, type Subject } from '../lib/subject';
import { atHome } from '../lib/athome';
import { answeredLater, arrived, canHear, useSpeaker, useTalk, useWait, type Exchange, type Said } from '../lib/talk';
import { talkBy, useTalkBy } from '../lib/talkby';
import { warmUp } from '../lib/voice';
import { chatAbout } from '../lib/carried';
import { useTalks, type EarlierTalk } from '../lib/talks';
import { ChatRow } from '../components/ChatRow';
import { rest } from '../lib/parts';
import { wishesIn } from '../lib/wishes';

const Egg = lazy(rest.Egg);

const BEAT = 1000;
const TWICE = 700; // a second tap on the same spot was meant for the button that was there

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** A question to tap has the title of a book between stars. */
const plain = (question: string) => question.replaceAll('*', '');
const Question = ({ of }: { of: string }) => of.split('*').map((part, n) => (n % 2 ? <cite key={n}>{part}</cite> : part));

/** How far somebody had read when they left the talk. */
let read: { top: number; end: boolean } | undefined;

/** A photo that was chosen and not sent yet: like the typed words it is still there after a look at something else. */
let chosen: { file: File; url: string } | undefined;

/** Whose surprise has been seen in this talk. */
const seen = new Set<string>();

/** In a room the next one takes a moment before joining in, as people do. Read aloud they take turns anyway. */
function useInTurn({ said, aloud }: Exchange & { aloud: boolean }): Said[] {
  const [come, setCome] = useState(1);
  if (!said.length && come > 1) setCome(1); // another question
  const waiting = said.length > come && !aloud && !reducedMotion();
  useEffect(() => {
    if (!waiting) return;
    const soon = setTimeout(() => setCome((n) => n + 1), BEAT);
    return () => clearTimeout(soon);
  }, [waiting, come]);
  return waiting ? [...said.slice(0, come), { who: said[come].who, to: said[come].to, text: '', books: [] }] : said;
}

export default function AskScreen({ library, ask, about }: { library: Library; ask?: string; about?: string }) {
  const topic = useMemo(() => subject(library, about), [library, about]);
  const same = useRef<string>(undefined);
  /** The photo they come with goes along with what they ask. */
  const see = async () => topic?.photo?.blob;
  const talk = useTalk((again = about ?? same.current) => ({ about: again, tells: onScreen(library, again) }), { see, name: 'talk', came: answeredAt('/ask') });
  const room = useRoom();
  const many = room.length > 1;
  const voice = useTalkBy() === 'voice';
  const [choosing, setChoosing] = useState(false);
  /** Where only the keyboard has a microphone, they speak into the field. */
  const [dictating, setDictating] = useState(false);
  const speaker = useSpeaker();
  const [text, setText] = useState(() => keep.get('draft') ?? '');
  useEffect(() => keep.set('draft', text || undefined), [text]);
  const [photo, setPhoto] = useState(chosen);
  useEffect(() => void (chosen = photo), [photo]);
  const field = useRef<HTMLTextAreaElement>(null);
  /** They are about to say something: only then is it of use whom they can say it to. */
  const [writing, setWriting] = useState(false);
  const now: Exchange = { ...talk, said: useInTurn(talk) };
  const lines = [...talk.past, now].filter((e) => e.heard || e.said.length || e.trouble);
  const busy = talk.phase !== 'idle';
  // Opened again from the list, it is still about the same.
  useEffect(() => void (same.current = lines.at(-1)?.about));
  const left = topic?.questions.filter((q) => !lines.some((e) => e.heard === plain(q) && e.about === about)) ?? [];
  /** They came with something new, under a talk that was about something else. */
  const fresh = topic && lines.length > 0 && !busy && lines.at(-1)!.about !== about;
  const wait = useWait(talk);
  const answered = answeredLater(lines);
  const chats = useTalks();
  /** What an answer is about, where that is something else than above it. */
  const topicAt = (n: number) => (lines[n] && lines[n].about !== lines[n - 1]?.about ? subject(library, lines[n].about) : undefined);
  // Others may have come since the last answer, or some have gone.
  const last = lines.findLastIndex((e) => e.said.length > 0);
  const news = last < 0 ? undefined : arrived(lines[last], room);
  /** Whoever is called by name answers alone. */
  const called = room.find((p) => text.startsWith(`${p.called},`));
  /** With only somebody's name in the field, the rest can be said aloud. */
  const calling = room.some((p) => text.trim() === `${p.called},`);

  // Back stops the talking first; an answer that is on its way still comes, to be read.
  useCover(busy && talk.aloud && !talk.typed, () => (talk.phase === 'listening' ? talk.stop() : talk.mute()));

  // Something else than this chat is about: that is a new chat, or nobody would find either of them again.
  const { ask: put, forget } = talk;
  const other = !busy && lines.length > 0 && (about ? lines.at(-1)!.about !== about : Boolean(ask));
  const [came] = useState(() => !cameBack());
  const begun = useRef<string>(undefined);
  useLayoutEffect(() => {
    const now = `${about} ${ask}`;
    if (begun.current === now) return;
    const first = begun.current === undefined;
    begun.current = now;
    if (!other || (first && !came) || (!about && !ask)) return;
    forget();
    seen.clear();
  }, [about, ask, other, came, forget]);

  // A question from somewhere else in the app is asked once.
  useEffect(() => {
    if (!ask) return;
    const soon = setTimeout(() => {
      go(chatAbout(about), { replace: true, still: true });
      void put(ask);
    });
    return () => clearTimeout(soon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, put]);

  // The newest words stay in sight, up to where the question would leave; unless somebody has scrolled up to read.
  // Whoever comes back from a book finds the place where they were, until they touch it.
  const box = useRef<HTMLDivElement>(null);
  const [back] = useState(() => (cameBack() ? read : undefined));
  const held = useRef(back);
  const atEnd = useRef(back?.end ?? true);
  const [away, setAway] = useState(false);
  /** How many of the questions have an answer they have had in sight. */
  const [sight, setSight] = useState(lines.length);
  const coming = talk.phase === 'thinking' || talk.phase === 'answering';
  if (coming && sight >= lines.length) setSight(lines.length - 1);
  const look = () => {
    const el = box.current;
    const last = el && [...el.querySelectorAll<HTMLElement>('.said')].at(-1);
    if (last && !coming && last.offsetTop < el.scrollTop + el.clientHeight) setSight(lines.length);
  };
  const follow = useCallback(() => {
    const el = box.current;
    if (!el) return;
    if (held.current) el.scrollTo({ top: held.current.top });
    if (held.current || !atEnd.current) return;
    const newest = el.querySelector<HTMLElement>('.fresh') ?? [...el.querySelectorAll<HTMLElement>('.mine')].at(-1);
    const top = newest ? Math.min(el.scrollHeight - el.clientHeight, newest.offsetTop - 12) : 0;
    if (top > el.scrollTop) el.scrollTo({ top }); // never back up: they may have read on
  }, []);
  const letGo = () => void (held.current = undefined);
  useLayoutEffect(follow);
  useLayoutEffect(look);
  useTabAgain(() => (letGo(), (atEnd.current = true), follow()));
  const blank = !lines.length;
  useLayoutEffect(() => void (blank && box.current?.scrollTo({ top: 0 })), [blank]); // what they had read is gone
  // Turned sideways, or with the keyboard open, there is less room.
  useEffect(() => {
    const sizes = new ResizeObserver(follow);
    if (box.current) for (const el of [box.current, ...box.current.children]) sizes.observe(el);
    return () => sizes.disconnect();
  }, [follow, blank]);

  // When it's about the book somebody comes from: once in a conversation, and not before the answer has been read.
  const [egg, setEgg] = useState<string>();
  const guest = !busy || talk.aloud ? atHome(library, talk) : undefined;
  const reading = talk.aloud ? 0 : Math.min(12_000, 2000 + talk.answer.length * 38);
  useEffect(() => {
    if (!guest || seen.has(guest)) return;
    const soon = setTimeout(() => {
      seen.add(guest);
      setEgg(guest);
    }, reading);
    return () => clearTimeout(soon);
  }, [guest, reading]);
  const unseen = !coming && sight < lines.length;
  const foot = useRef<HTMLElement>(null);
  const ground = useCallback(() => foot.current?.getBoundingClientRect().top, []);

  /** Straight from the tap: only then may the microphone, or the keyboard, come up. */
  const dictate = () => {
    letGo();
    atEnd.current = true;
    if (canHear()) return talk.listen();
    warmUp(); // the answer is said aloud
    flushSync(() => setDictating(true));
    field.current?.focus();
  };

  const sent = useRef(0);
  const send = (words: string) => {
    if (!words && !photo) return;
    letGo();
    atEnd.current = true;
    sent.current = Date.now();
    void talk.ask(words || 'What book is this?', { photo: photo?.file, aloud: voice });
    setText('');
    setPhoto(undefined);
    field.current?.blur();
  };
  const anew = () => {
    talk.forget();
    seen.clear();
  };
  const call = (p: Persona) => {
    setText((t) => `${p.called}, ${t.replace(new RegExp(`^(${room.map((r) => r.called).join('|')}), `), '')}`);
    field.current?.focus();
  };

  return (
    <main className={`chat${egg ? ` egg--${egg}` : ''}`} onPointerDownCapture={letGo} onWheelCapture={letGo} onKeyDownCapture={letGo}>
      <header className="chat__top">
        <button type="button" className="round" aria-label="Back" onClick={() => goBack('/')}>
          <ArrowLeft />
        </button>
        <button type="button" className="chat__who" aria-haspopup="dialog" onClick={() => setChoosing(true)}>
          <Host room={room} size={38} />
          <span>
            <h1>
              {many ? 'The book club' : room[0].name}
              <ChevronDown aria-hidden />
            </h1>
            <small>{many ? (room.length > 3 ? `${COUNT[room.length]} librarians` : room.map((p) => p.called).join(', ')) : (room[0].from ?? 'Your librarian')}</small>
          </span>
        </button>
        <SoundButton talk={talk} named />
        {chats.length > 0 && (
          <Link to="/chats" className="round round--named" aria-label="All your chats">
            <MessagesSquare />
            <small aria-hidden>Chats</small>
          </Link>
        )}
        {lines.length > 0 && (
          <button type="button" className="round round--named" aria-label="New chat" onClick={anew}>
            <SquarePen />
            <small aria-hidden>New</small>
          </button>
        )}
      </header>

      <div
        className="chat__said"
        ref={box}
        onScroll={({ currentTarget: el }) => {
          const left = el.scrollHeight - el.scrollTop - el.clientHeight;
          if (!held.current) atEnd.current = left < 90;
          read = { top: el.scrollTop, end: atEnd.current };
          setAway(left > 240);
          look();
        }}
      >
        {!lines.length && (!busy || (talk.phase === 'listening' && !talk.heard)) ? (
          <Opening library={library} room={room} topic={topic} onAsk={send} onEgg={setEgg} onCall={call} onChoose={() => setChoosing(true)} writing={writing} chats={chats.filter((t) => t.id !== talk.id)} onOpen={talk.bringBack} />
        ) : (
          <ol aria-live="polite" aria-busy={busy}>
            {lines.map((exchange, n) => (
              <Fragment key={n}>
                <Lines
                  library={library}
                  exchange={exchange}
                  cards={carded(lines[n - 1]).filter((id) => id !== topicAt(n - 1)?.book?.work.id)}
                  later={lines.slice(n + 1).flatMap((e) => e.said)}
                  more={exchange === now && busy && !talk.whole}
                  topic={topicAt(n)}
                  speaker={exchange === now ? speaker : undefined}
                  answered={answered.has(exchange)}
                  before={lines[n - 1]?.said.at(-1)?.who}
                  onCall={busy ? undefined : call}
                  onAgain={busy ? undefined : () => (letGo(), (atEnd.current = true), talk.again(exchange))}
                />
                {n === last && news && (
                  <li className="arrived">
                    <Faces room={room} size={26} />
                    {news}
                  </li>
                )}
              </Fragment>
            ))}
            {fresh && (
              <li className="fresh">
                <Topic topic={topic} width={46} />
                <Chips questions={left} onAsk={send} />
              </li>
            )}
            {(talk.phase === 'thinking' || talk.doing) && (
              <li className="said said--soon">
                <p>
                  <i className="dots" aria-hidden />
                  <span className={wait.line === 'One moment' ? 'unseen' : ''}>{wait.long ? `${wait.line}. You can leave this screen. The answer will be here when you come back.` : wait.line}</span>
                </p>
              </li>
            )}
            {left.length > 0 && !busy && !fresh && (
              <li>
                <Chips questions={left} onAsk={send} />
              </li>
            )}
          </ol>
        )}
      </div>

      <footer className="chat__foot" ref={foot}>
        {away && (
          <button type="button" className="round chat__down" aria-label={unseen ? 'Go to the new answer' : 'Go to the end'} onClick={() => box.current?.scrollTo({ top: box.current.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' })}>
            <ArrowDown />
            {unseen && <i className="nav__badge nav__badge--news" aria-hidden />}
          </button>
        )}
        {many && (writing || (topic && !lines.length && !busy)) && (
          <div className="chat__room" role="group" aria-label="Ask one of them">
            {room.map((p) => (
              <button key={p.key} type="button" aria-label={`Ask ${p.name}`} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => call(p)}>
                <Face who={p.key} size={38} speaking={speaker === p.key} />
              </button>
            ))}
          </div>
        )}
        {many && called && !busy && (
          <p className="chat__only">
            Only {called.called} will answer
            <button type="button" onClick={() => (setText((t) => t.slice(called.called.length + 1).trimStart()), field.current?.focus())}>
              Ask everybody
            </button>
          </p>
        )}
        {talk.ear && (
          <p className="chat__ear" role="status">
            {talk.ear}
          </p>
        )}
        {busy && talk.aloud && !talk.typed ? (
          <TalkButton library={library} talk={talk} count={11} onPress={canHear() ? undefined : () => (talk.phase === 'answering' ? (flushSync(talk.stop), dictate()) : talk.done())} />
        ) : voice && !busy && !photo && !dictating && !text ? (
          <div className="chat__voice">
            <PhotoButton className="round" label="Show a photo" onPhotos={([file]) => setPhoto({ file, url: URL.createObjectURL(file) })}>
              <Camera />
            </PhotoButton>
            <TalkButton library={library} talk={talk} count={7} idle="Tap to talk" onPress={dictate} />
            <button type="button" className="round" aria-label="Type instead" onClick={() => (flushSync(() => talkBy.choose('type')), field.current?.focus())}>
              <Keyboard />
            </button>
          </div>
        ) : (
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(text.trim());
            }}
          >
            {topic && (
              <span className="composer__topic">
                <Topic topic={topic} />
                <button type="button" aria-label={`Stop asking about ${topic.title}`} onClick={() => go('/ask', { replace: true, still: true })}>
                  <X />
                </button>
              </span>
            )}
            {photo && (
              <span className="composer__photo">
                <img src={photo.url} alt="The photo that goes with your question" />
                <button type="button" aria-label="Remove the photo" onClick={() => setPhoto(undefined)}>
                  <X />
                </button>
              </span>
            )}
            <PhotoButton className="round" label="Show a photo" onPhotos={([file]) => setPhoto({ file, url: URL.createObjectURL(file) })}>
              <Camera />
            </PhotoButton>
            <textarea
              ref={field}
              rows={1}
              value={text}
              onFocus={() => setWriting(true)}
              onBlur={() => (setWriting(false), setDictating(false))}
              // Enter sends. A phone's keyboard may only say so by putting in a new line.
              onChange={(e) => ((e.nativeEvent as InputEvent).inputType === 'insertLineBreak' ? send(text.trim()) : (talk.ear && talk.type(), setText(e.target.value)))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                send(text.trim());
              }}
              placeholder={dictating ? 'Tap the microphone key and speak' : `Ask ${nameOf(room)}${topic ? ` about ${topic.key.startsWith('author:') ? topic.title : 'it'}` : ''}`}
              aria-label="Your question"
              enterKeyHint="send"
              autoComplete="off"
            />
            {busy && !text.trim() && !photo ? (
              <button type="button" className="round composer__go composer__stop" aria-label="Stop" onClick={() => Date.now() - sent.current > TWICE && talk.stop()}>
                <Square />
              </button>
            ) : (text.trim() && !calling) || photo || !canHear() ? (
              <button type="submit" className="round composer__go" aria-label="Send" disabled={(!text.trim() || calling) && !photo}>
                <ArrowUp />
              </button>
            ) : (
              <button type="button" className="round composer__go" aria-label="Ask aloud" onClick={() => (letGo(), (atEnd.current = true), talk.listen(text.trim(), () => setText('')))}>
                <Mic />
              </button>
            )}
          </form>
        )}
      </footer>
      {choosing && <Company about={about} onClose={() => setChoosing(false)} />}
      {egg && (
        <Suspense>
          <Egg key={egg} who={egg} ground={ground} onDone={() => setEgg(undefined)} />
        </Suspense>
      )}
    </main>
  );
}

/** What a question is about, small. */
function Topic({ topic: { key, title, book }, width = 22 }: { topic: Subject; width?: number }) {
  return (
    <Link className="topic" to={`/${key.replace(':', '/')}`}>
      {book && <BookCover book={book} width={width} />}
      <span>{title}</span>
    </Link>
  );
}

const Chips = ({ questions, onAsk }: { questions: string[]; onAsk: (question: string) => void }) => (
  <div className="chips">
    {questions.map((q) => (
      <button key={q} type="button" onClick={() => onAsk(plain(q))}>
        <Question of={q} />
      </button>
    ))}
  </div>
);

interface LinesProps {
  library: Library;
  exchange: Exchange;
  /** What had its card in the answer above it. */
  cards: Id[];
  /** Everything that was said after it. */
  later: Said[];
  /** It is still being written. */
  more: boolean;
  /** What it is about, when that is something else than before. */
  topic?: Subject;
  speaker?: string;
  /** The answer below is for this one too. */
  answered: boolean;
  /** Who spoke last before this. */
  before?: string;
  onCall?: (p: Persona) => void;
  onAgain?: () => void;
}

const carded = (exchange?: Exchange): Id[] => exchange?.said.flatMap((s) => [...s.books, ...(s.things ?? [])]) ?? [];

function Lines({ library, exchange, cards: above, later, more, topic, speaker, answered, before, onCall, onAgain }: LinesProps) {
  const wishes = useMemo(() => wishesIn(library, exchange), [library, exchange]);
  const many = persona.room.length > 1;
  // A book has its card once: not again under every answer, and not when it is what they are talking about.
  const there: (Id | undefined)[] = [subject(library, exchange.about)?.book?.work.id, ...above];
  const anew = (ids: Id[] = []) => ids.filter((id) => !there.includes(id));
  const { said } = exchange;
  const hanging = (n: number) => Boolean(said[n]?.to) && said[n].to === said[n - 1]?.who;
  const writing = more || said.some((s) => !s.text);
  /** The books of a few turns that hang together come under the last of them, once everything is said. */
  const cardsAt = (n: number) => {
    let from = n;
    while (hanging(from)) from--;
    return hanging(n + 1) || (writing && many) ? undefined : said.slice(from, n + 1);
  };
  return (
    <>
      {(exchange.heard || exchange.photo) && (
        <li className="mine">
          {topic && <Topic topic={topic} />}
          {exchange.photo && <img src={exchange.photo} alt="The photo you showed" />}
          <p>{exchange.heard}</p>
        </li>
      )}
      {exchange.slip && topic && (
        <li className="mine">
          <Topic topic={topic} />
        </li>
      )}
      {said.map((turn, n) => {
        const who = personaOf(turn.who);
        const cards = cardsAt(n);
        const told = toldIn(library, cards ?? [], { about: exchange.about, later });
        const lent = told.map((loan) => loan.book);
        // A reply to what stands right above it hangs on that; one to something further up only shows whom it is for.
        const hangs = !exchange.slip && hanging(n);
        return (
          <li key={n} className={`said${turn.to ? ' is-reply' : ''}${hangs ? ' hangs' : ''}${exchange.slip ? ' on-slip' : ''}`} style={{ '--cloth': who.cloth } as CSSProperties}>
            <div>
              {!many && who.key === (n ? said[n - 1].who : before) ? (
                <b className="unseen">{who.name}</b> // the only one there, and they know who it is
              ) : (
                <span className="said__who">
                  <button type="button" aria-label={many ? `Ask ${who.name}` : undefined} disabled={!many || !onCall || !persona.room.includes(who)} onClick={() => onCall?.(who)}>
                    <Face who={who.key} size={28} speaking={speaker === who.key} />
                    <b>{who.name}</b>
                  </button>
                  {turn.to && <small>to {personaOf(turn.to).called}</small>}
                </span>
              )}
              <p>{exchange.slip ? <Written who={turn.who} text={turn.text} /> : turn.text ? <Words text={turn.text} /> : <i className="dots" aria-label={`${who.called} is about to speak`} />}</p>
            </div>
            {!(more && n === said.length - 1) && <LookedUp pages={turn.pages ?? []} />}
            {cards && (
              <>
                <Mentioned library={library} ids={anew(cards.flatMap((s) => s.books)).filter((id) => !lent.includes(id))} things={anew(cards.flatMap((s) => s.things ?? []))} />
                <Loaned library={library} told={told} />
                <Wished library={library} wishes={wishes.slice(n + 1 - cards.length, n + 1).flat()} />
                <Noted library={library} notes={cards.flatMap((s) => s.notes ?? [])} />
              </>
            )}
          </li>
        );
      })}
      {!answered && (exchange.trouble || (exchange.joined && onAgain)) && (
        <li className="chat__trouble">
          {exchange.trouble}
          {exchange.heard && onAgain && (
            <button type="button" onClick={onAgain}>
              <RotateCcw aria-hidden />
              Ask again
            </button>
          )}
        </li>
      )}
    </>
  );
}

// ------------------------------------------------------------------------- before anything is said

/** A few questions that make sense for this library; others tomorrow. */
function starters(library: Library, room: Persona[]): string[] {
  const day = Math.floor(Date.now() / 864e5);
  const known = library.owned.filter((b) => b.work.about && b.front);
  const book = known.length ? known[(day * 7) % known.length] : undefined;
  const gaps = library.data.series.filter((s) => {
    const { have, missing } = library.stock(s);
    return have > 0 && missing.length > 0;
  });
  const series = gaps.length ? gaps[day % gaps.length] : undefined;
  const someone = room[day % room.length];
  return [
    'What should I read tonight?',
    book && `Is *${plain(book.work.title)}* any good?`,
    room.length > 1 ? `${someone.called}, which book would you give a friend?` : 'Which of my books have I forgotten about?',
    series && `What are we missing from *${plain(series.name)}*?`,
  ].filter((q) => q !== undefined);
}

interface OpeningProps {
  library: Library;
  room: Persona[];
  topic?: Subject;
  onAsk: (question: string) => void;
  onEgg: (who: string) => void;
  onCall: (p: Persona) => void;
  onChoose: () => void;
  /** The faces are over the keyboard then. */
  writing: boolean;
  chats: EarlierTalk[];
  onOpen: (id: string) => void;
}

function Opening({ library, room, topic, onAsk, onEgg, onCall, onChoose, writing, chats, onOpen }: OpeningProps) {
  const questions = useMemo(() => topic?.questions ?? starters(library, room), [library, room.length, topic]); // eslint-disable-line react-hooks/exhaustive-deps
  const many = room.length > 1;
  return (
    <div className="opening">
      {topic?.book ? (
        <div className="opening__book">
          <BookCover book={topic.book} width={132} />
          <Faces room={room} size={54} />
        </div>
      ) : topic?.photo ? (
        <div className="opening__book">
          <img className="opening__photo" src={topic.photo.url} alt="Your photo" />
          <Faces room={room} size={54} />
        </div>
      ) : many ? (
        <ClubRoom className="opening__room" room={room} onCall={writing ? undefined : onCall} />
      ) : (
        <button type="button" className={`opening__print is-${room[0].key}`} aria-label={room[0].name} disabled={!room[0].from} onClick={() => onEgg(room[0].key)}>
          <img src={portrait(room[0].key)} alt="" width={600} height={600} />
        </button>
      )}
      {/* The club has its name over it already. */}
      <h2 className={topic || !many ? undefined : 'unseen'}>{topic ? topic.title : many ? 'Ask the book club' : room[0].name}</h2>
      <p>
        {topic
          ? topic.line
          : many
            ? <>One or more of them will answer.<span className="opening__tap"> Tap somebody to ask only them.</span></>
            : room[0].line}
      </p>
      {!topic && (
        <nav className="opening__ways" aria-label="Your librarians">
          <button type="button" onClick={onChoose}>
            <Users aria-hidden /> Who answers
          </button>
          <Link to="/you">
            <Heart aria-hidden /> What they know
          </Link>
        </nav>
      )}
      <Chips questions={questions} onAsk={onAsk} />
      {chats.length > 0 && <Before library={library} topic={topic} chats={chats} onOpen={onOpen} />}
    </div>
  );
}

const FEW = 3;
/** The latest chats, or those about this book. A tap opens one, and it goes on from there. */
function Before({ library, topic, chats, onOpen }: { library: Library; topic?: Subject; chats: EarlierTalk[]; onOpen: (id: string) => void }) {
  const same = topic ? chats.filter((t) => t.past.some((e) => e.about && subject(library, e.about)?.key === topic.key)) : [];
  const few = (same.length ? same : chats).slice(0, FEW);
  return (
    <section className="earlier" aria-label="Earlier chats">
      <h3>{same.length ? 'You talked about this before' : 'Your chats'}</h3>
      <ul>
        {few.map((chat) => (
          <ChatRow key={chat.id} library={library} chat={chat} onOpen={() => onOpen(chat.id)} />
        ))}
      </ul>
      <Link to="/chats" className="textlink">
        All chats
      </Link>
    </section>
  );
}
