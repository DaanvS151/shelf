/** Who answers, and how you talk with them: opened by holding the librarian in the menu, or from the top of a talk. */
import { BookOpenText, Check, Keyboard, Mic } from 'lucide-react';
import { lazy, Suspense, useSyncExternalStore, type CSSProperties } from 'react';
import { useCompany } from '../lib/company';
import { loadVoices } from '../lib/parts';
import { MOST, nameOf, PERSONAS, portrait } from '../lib/persona';
import { go } from '../lib/router';
import { talkBy, useTalkBy } from '../lib/talkby';
import { canHear, canSpeak, onSound, settings, warmUp } from '../lib/voice';
import { Link } from './Bits';
import { Host } from './Faces';
import { Sheet } from './Sheet';

const OwnVoices = loadVoices && lazy(loadVoices);

export function Company({ onClose, about }: { onClose: () => void; /** What they were talking about, to go on with it. */ about?: string }) {
  const { room, many, pick, club, alone } = useCompany();
  const by = useTalkBy();
  const reads = useSyncExternalStore(onSound, () => settings.reads);
  const with_ = about ? `?about=${encodeURIComponent(about)}` : '';
  return (
    <Sheet title="Who do you want to talk to?" onClose={onClose}>
      <div className="company">
        <div className="choice" role="group" aria-label="How many">
          <button type="button" aria-pressed={many} onClick={club}>
            The book club
          </button>
          <button type="button" aria-pressed={!many} onClick={alone}>
            One librarian
          </button>
        </div>
        <ul className="company__people">
          {PERSONAS.map((p) => (
            <li key={p.key} style={{ '--cloth': p.cloth } as CSSProperties}>
              <button type="button" aria-pressed={room.includes(p)} aria-label={p.name} onClick={() => pick(p)}>
                <span>
                  <img src={portrait(p.key, true)} width={132} height={132} alt="" draggable={false} />
                  {room.includes(p) && <Check aria-hidden />}
                </span>
                {p.called}
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">{many ? `Tap somebody to add or remove them. ${room.length} of ${MOST} are in the club now.` : room[0].line}</p>
        <div className="choice" role="group" aria-label="How you talk">
          <button type="button" aria-pressed={by === 'voice'} onClick={() => (warmUp(), talkBy.choose('voice'))}>
            <Mic aria-hidden /> Voice
          </button>
          <button type="button" aria-pressed={by === 'type'} onClick={() => talkBy.choose('type')}>
            <Keyboard aria-hidden /> Typing
          </button>
        </div>
        {by === 'voice' && !canHear() && <p className="hint">Here you speak with the microphone key on your phone’s keyboard: this app gives the page no microphone of its own.</p>}
        {by === 'type' && (
          <label className="switch">
            <span>
              <b>Read replies aloud</b>
            </span>
            <input type="checkbox" role="switch" checked={reads} onChange={(e) => (warmUp(), (settings.reads = e.target.checked))} />
          </label>
        )}
        {(by === 'voice' || reads) && !canSpeak() && <p className="hint">The answers can’t be read aloud in this app. Open the page in Chrome to hear them.</p>}
        {(by === 'voice' || reads) && OwnVoices && (
          <Suspense>
            <OwnVoices />
          </Suspense>
        )}
        <div className="company__go">
          <button type="button" className="button" data-first onClick={() => (onClose(), go(`/ask${with_}`))}>
            <Host room={room} size={30} /> Talk to {nameOf(room)}
          </button>
        </div>
        <Link className="company__more" to={`/librarians${with_}`}>
          <BookOpenText aria-hidden /> Read about them and hear their voices
        </Link>
      </div>
    </Sheet>
  );
}
