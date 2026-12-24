/** "What next?" on a page of its own, for when it isn't on Home. */
import { useState } from 'react';
import { Empty, TopBar } from '../components/Bits';
import { AllOfThem, Taken, useNext, WhatNext } from '../components/WhatNext';
import type { Library } from '../data/library';
import { takenOf } from '../lib/whatnext';

export default function NextScreen({ library }: { library: Library }) {
  const [, look] = useState(0);
  const again = () => look((n) => n + 1);
  const taken = takenOf(library);
  const next = useNext(library, !taken);
  return (
    <main>
      <TopBar title={taken ? 'You are reading' : 'What next?'} back="/more">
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
      </div>
    </main>
  );
}
