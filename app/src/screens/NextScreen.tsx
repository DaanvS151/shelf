/** "What next?" on a page of its own, for when it isn't on Home. */
import { ChevronRight, Heart } from 'lucide-react';
import { useState } from 'react';
import { Empty, Link, TopBar } from '../components/Bits';
import { AllOfThem, Taken, useNext, WhatNext } from '../components/WhatNext';
import type { Library } from '../data/library';
import { useRoom } from '../lib/persona';
import { mayInvite, round, tellThem } from '../lib/taste';
import { plural } from '../lib/text';
import { takenOf } from '../lib/whatnext';

export default function NextScreen({ library }: { library: Library }) {
  const [, look] = useState(0);
  const again = () => look((n) => n + 1);
  const taken = takenOf(library);
  const next = useNext(library, !taken);
  const room = useRoom();
  const invite = mayInvite(library);
  return (
    <main>
      <TopBar title={taken ? 'You are reading' : 'What next?'} back="/">
        {next && (
          <span className="whatnext__ways">
            <AllOfThem library={library} next={next} />
          </span>
        )}
      </TopBar>
      <div className="page">
        {taken ? (
          <Taken library={library} book={taken} onChange={again} />
        ) : next ? (
          <WhatNext library={library} next={next} onChange={again} />
        ) : (
          <Empty title="No book to choose from">
            <p>Here you can choose from the books on your shelves that you haven’t read.</p>
          </Empty>
        )}
        {invite && (
          <Link to="/taste" className="ask">
            <Heart aria-hidden />
            <span className="ask__text">
              <b>{tellThem(room)}</b>
              <span>{invite === 'begun' ? `${plural(round().count, 'book')} so far. Go on where you stopped` : 'A quick round through your books'}</span>
            </span>
            <ChevronRight aria-hidden />
          </Link>
        )}
      </div>
    </main>
  );
}
