/** Every chat with the librarians in one list, wherever in the app it began. */
import { Search, SquarePen, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Empty, TopBar } from '../components/Bits';
import { chatTitle, ChatRow } from '../components/ChatRow';
import type { Library } from '../data/library';
import { personaOf } from '../lib/persona';
import { beneath, finish, go } from '../lib/router';
import { conversation } from '../lib/talk';
import { hasWords, useTalks, type EarlierTalk } from '../lib/talks';
import { capital, when } from '../lib/text';

const FEW = 5; // with so many nobody has to search
const last = { typed: '' };

export default function ChatsScreen({ library }: { library: Library }) {
  const chats = useTalks();
  const [talk] = useState(() => conversation('talk'));
  const [typed, setTyped] = useState(last.typed);
  useEffect(() => void (last.typed = typed), [typed]);
  const days = useMemo(() => {
    const byDay = new Map<string, EarlierTalk[]>();
    for (const chat of chats) {
      if (typed.trim() && !hasWords(chat, typed, (who) => personaOf(who).name, chatTitle(library, chat))) continue;
      const day = capital(when(new Date(chat.at).toISOString()));
      byDay.set(day, [...(byDay.get(day) ?? []), chat]);
    }
    return byDay;
  }, [chats, typed, library]);
  /** Back from the chat leads where it led before, not to this list. */
  const toChat = () => (beneath() === 'ask' ? finish('/ask', 1) : go('/ask', { replace: true }));
  const open = (chat: EarlierTalk) => {
    if (chat.id !== talk.id) talk.bringBack(chat.id);
    toChat();
  };
  const anew = () => {
    talk.forget();
    toChat();
  };
  return (
    <main>
      <TopBar title="Chats" back="/ask" />
      <div className="page history chats">
        <button type="button" className="button chats__new" onClick={anew}>
          <SquarePen aria-hidden /> New chat
        </button>
        {(chats.length > FEW || typed) && (
          <div className="search search--plain">
            <Search aria-hidden />
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A word, a book or a librarian" aria-label="Search your chats" autoComplete="off" autoCorrect="off" spellCheck={false} />
            {typed && (
              <button type="button" aria-label="Clear" onClick={() => setTyped('')}>
                <X />
              </button>
            )}
          </div>
        )}
        {[...days].map(([day, some]) => (
          <section key={day} className="earlier" aria-label={day}>
            <h3>{day}</h3>
            <ul>
              {some.map((chat) => (
                <ChatRow key={chat.id} library={library} chat={chat} timed now={chat.id === talk.id && talk.state.past.length + talk.state.said.length > 0} onOpen={() => open(chat)} />
              ))}
            </ul>
          </section>
        ))}
        {!days.size &&
          (typed.trim() ? (
            <Empty title={`Nothing found for “${typed.trim()}”`}>
              <p>Search for a word from your question or from the answer.</p>
            </Empty>
          ) : (
            <Empty title="No chats yet">
              <p>Everything you ask the librarians is kept here, wherever in the app you asked it.</p>
            </Empty>
          ))}
      </div>
    </main>
  );
}
