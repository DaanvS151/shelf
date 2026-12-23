/** Which book a spine probably is, to say yes or no to. */
import type { ReactNode } from 'react';
import type { Candidate } from '../data/types';
import { Cover } from './Cover';

export function Guess({ book: { title, authors, year, contents, coverUrl }, colour, children }: { book: Candidate; colour?: string; /** The heading, when it isn't the title. */ children?: ReactNode }) {
  return (
    <section className="guess">
      <Cover title={title} author={authors?.[0]} url={coverUrl} colour={colour} width={84} />
      <div>
        {children ?? <h3>{title}</h3>}
        <p>{[authors?.join(' & '), year].filter(Boolean).join(' · ')}</p>
        {contents && contents.length > 1 && <p className="hint">With {contents.join(', ')}</p>}
      </div>
    </section>
  );
}
