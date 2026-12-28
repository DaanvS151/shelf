/** One chat in a list: who spoke, what it began with, and what it was about. */
import { X } from 'lucide-react';
import type { Library } from '../data/library';
import { personaOf } from '../lib/persona';
import { subject } from '../lib/subject';
import { dropTalk, type EarlierTalk } from '../lib/talks';
import { capital, when } from '../lib/text';
import { Faces } from './Faces';
import { toast } from './Toasts';

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const spokeIn = ({ past }: EarlierTalk) => {
  const spoke = past.flatMap((e) => e.said.map((s) => s.who));
  return [...new Set(spoke.length ? spoke : past.flatMap((e) => e.people ?? []))];
};
export const chatTitle = (library: Library, { about }: EarlierTalk) => subject(library, about)?.title;

/** `timed`: it stands under its day, so the row has the hour. */
export function ChatRow({ library, chat, timed, now, onOpen }: { library: Library; chat: EarlierTalk; timed?: boolean; now?: boolean; onOpen: () => void }) {
  const at = new Date(chat.at);
  const drop = () => {
    const undo = dropTalk(chat.id);
    toast('Chat deleted', { action: { label: 'Undo', run: undo } });
  };
  const line = [chatTitle(library, chat), timed ? clock.format(at) : capital(when(at.toISOString())), now && 'open now'].filter(Boolean).join(' · ');
  return (
    <li>
      <button type="button" className="earlier__open" onClick={onOpen}>
        <Faces room={spokeIn(chat).map(personaOf)} size={34} most={2} />
        <span>
          <b>{chat.asked}</b>
          <small>{line}</small>
        </span>
      </button>
      <button type="button" className="round" aria-label={`Delete the chat that began with ${chat.asked}`} onClick={drop}>
        <X />
      </button>
    </li>
  );
}
