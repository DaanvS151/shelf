/** What the librarians know about you: every fact on its own, to change or to throw away, and how much you said about your books. */
import { ChevronRight, Pencil, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Section, TopBar } from '../components/Bits';
import { toast } from '../components/Toasts';
import type { Library } from '../data/library';
import type { Memory } from '../data/types';
import { onForgetPerson } from '../lib/keep';
import { forget, known, memories, MEMORY_LENGTH, note, reword } from '../lib/memory';
import { personaOf, useRoom } from '../lib/persona';
import { tellThem } from '../lib/taste';
import { capital, plural, when } from '../lib/text';

/** What was half typed about themselves when they left this screen, for as long as the app is open. */
let begun = '';
onForgetPerson(() => void (begun = ''));

/** A line to write in. `save` says why it can't be saved, if it can't. */
function Line({ label, text: before = '', button, example, save, onDone }: { label: string; text?: string; button: string; example?: string; save: (text: string) => string | undefined; onDone?: () => void }) {
  const [text, setText] = useState(before || begun);
  useEffect(() => {
    if (!before) begun = text;
  }, [before, text]);
  const [refused, setRefused] = useState<string>();
  const send = () => {
    if (!text.trim()) return;
    const why = save(text);
    setRefused(why);
    if (why) return;
    setText('');
    onDone?.();
  };
  return (
    <form
      className="known__line"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        rows={1}
        value={text}
        maxLength={MEMORY_LENGTH}
        placeholder={example}
        aria-label={label}
        autoFocus={Boolean(onDone)}
        enterKeyHint="done"
        // It is one line of text, so Enter saves it. A phone's keyboard may only say so by putting in a new line.
        onChange={(e) => ((e.nativeEvent as InputEvent).inputType === 'insertLineBreak' ? send() : (setText(e.target.value), setRefused(undefined)))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          send();
        }}
      />
      <div className="buttons">
        <button type="submit" className="button" disabled={!text.trim()}>
          {button}
        </button>
        {onDone && (
          <button type="button" className="button button--soft" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
      {refused && <p role="alert">{refused}</p>}
    </form>
  );
}

function Fact({ memory: { id, text, by, at } }: { memory: Memory }) {
  const [changing, setChanging] = useState(false);
  if (changing) {
    return (
      <li className="set">
        <Line label="Change the words" text={text} button="Save" save={(words) => reword(id, words)} onDone={() => setChanging(false)} />
      </li>
    );
  }
  const remove = () => toast('Your librarians have forgotten it', { action: { label: 'Undo', run: forget(id) } });
  return (
    <li className="set">
      <span className="set__text">
        <b>{text}</b>
        <span>
          {by ? `Noted by ${by === 'plain' ? 'the librarian' : personaOf(by).called}` : 'Written by you'}, {when(at)}
        </span>
      </span>
      <button type="button" className="round" aria-label={`Change: ${text}`} onClick={() => setChanging(true)}>
        <Pencil />
      </button>
      <button type="button" className="round" aria-label={`Remove: ${text}`} onClick={remove}>
        <X />
      </button>
    </li>
  );
}

export default function YouScreen({ library }: { library: Library }) {
  const facts = memories(library);
  const { marked, read, loved, reading, want, notForMe, gaveUp } = known(library);
  const counts = [
    read && (loved === read ? `${read} you loved` : `${read} read${loved ? `, ${loved} of them loved` : ''}`),
    reading && `${reading} you are reading`,
    want && `${want} you want to read`,
    notForMe && `${notForMe} not for you`,
    gaveUp && `${gaveUp} you gave up on`,
  ].filter(Boolean);
  const add = (text: string) => {
    const done = note(capital(text.trim()));
    if ('refused' in done) return done.refused;
    return 'known' in done ? 'They know that already' : undefined;
  };
  return (
    <main>
      <TopBar title="What your librarians know" back="/more" />
      <div className="page known">
        <p>They use this when they choose a book for you. Nobody else in the house can see it.</p>
        <Line label="Tell them something about you" button="Add" example="For example: likes short books" save={add} />
        {facts.length > 0 ? (
          <ul className="sets" aria-label="What they know">
            {[...facts].reverse().map((memory) => (
              <Fact key={memory.id} memory={memory} />
            ))}
          </ul>
        ) : (
          <p className="hint">Nothing yet. They also note things while you talk with them.</p>
        )}
        <Section title="Your books">
          <p>{marked ? `You said something about ${plural(marked, 'book')}${counts.length ? `: ${counts.join(', ')}` : ''}.` : 'You haven’t said anything about your books yet.'}</p>
          <div className="sets">
            <Link to="/taste" className="set">
              <span className="set__text">
                <b>{tellThem(useRoom())}</b>
                <span>A quick round through your books</span>
              </span>
              <ChevronRight aria-hidden />
            </Link>
          </div>
        </Section>
      </div>
    </main>
  );
}
