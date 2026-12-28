/** A book that was seen in a photo: do we have it, where, and what can be done about it. */
import { Check, Heart, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Verdict } from '../api';
import type { Library } from '../data/library';
import type { Copy } from '../data/types';
import type { Told } from '../lib/verdict';
import { statusLine } from './Bits';
import { Cover } from './Cover';

export function Badge({ tone }: { tone: Told['tone'] }) {
  return (
    <span className={`badge is-${tone}`} aria-hidden>
      {tone === 'have' ? <Check /> : tone === 'wish' ? <Heart /> : tone === 'gap' ? <Plus /> : null}
    </span>
  );
}

/** The copy that `tell` is about. */
export function copyIn({ copies }: Verdict, library: Library): Copy | undefined {
  const ours = copies?.flatMap((id) => library.copies.get(id) ?? []) ?? [];
  return ours.find((c) => c.status === 'on_shelf' && library.placeOf(c)) ?? ours.find(statusLine) ?? ours[0];
}

/** `big` when it is the only one. The children are its buttons. */
export function VerdictCard({ verdict: v, told, library, big, children }: { verdict: Verdict; told: Told; library: Library; big: boolean; children: ReactNode }) {
  const copy = copyIn(v, library);
  const front = v.work ? library.book(v.work)?.front : undefined; // the one it has in every list
  return (
    <article className={`verdict is-${told.tone}`}>
      <Cover title={v.title} author={v.authors[0]} image={front} url={v.coverUrl} colour={(copy && library.placeOf(copy)?.colour) ?? v.colour} width={big ? 88 : 46} />
      <div className="verdict__text">
        <p className="verdict__head">
          <Badge tone={told.tone} /> {told.head}
        </p>
        <h3>{v.title}</h3>
        <p>{[v.authors.slice(0, 2).join(' & '), v.year].filter(Boolean).join(' · ')}</p>
        {told.line && <p className={copy && statusLine(copy) ? 'is-missing' : 'verdict__line'}>{told.line}</p>}
        {told.doubt && (big || told.hint) && <p className="verdict__line">{told.doubt}</p>}
      </div>
      <div className="verdict__buttons">{children}</div>
    </article>
  );
}
