import { MapPin } from 'lucide-react';
import { Fragment, type CSSProperties, type ReactNode } from 'react';

export function LocationChip({ id }: { id: string }) {
  return (
    <span className="loc-chip" aria-label={`Compartment ${id}`}>
      <MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
      {id}
    </span>
  );
}

const LEVELS = [
  { min: 0.7, label: 'Likely', color: 'var(--sage)' },
  { min: 0.4, label: 'Unsure', color: 'var(--amber)' },
  { min: 0, label: 'Long shot', color: 'var(--rust)' },
];

export function ConfidenceMeter({ value }: { value: number }) {
  const level = LEVELS.find((l) => value >= l.min) ?? LEVELS[2];
  const on = Math.max(1, Math.round(value * 5));
  return (
    <span className="meter" style={{ '--meter': level.color } as CSSProperties} title={`Agent confidence ${Math.round(value * 100)}%`}>
      <span className="meter__bars" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={i < on ? 'on' : undefined} />
        ))}
      </span>
      {level.label} · {Math.round(value * 100)}%
    </span>
  );
}

/** Wraps words of `text` whose normalised form matched the search in <mark>. */
export function Highlight({ text, terms, normalize }: { text: string; terms: string[]; normalize: (s: string) => string }) {
  if (terms.length === 0) return <>{text}</>;
  const set = new Set(terms);
  const parts = text.split(/(\s+|[-–—,.:;!?()"“”]+)/);
  return (
    <>
      {parts.map((part, i) => {
        const norm = normalize(part).replace(/['’]s$/, '').replace(/['’]/g, '');
        return set.has(norm) ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty__icon">{icon}</div>
      <p className="empty__title">{title}</p>
      {children}
    </div>
  );
}
