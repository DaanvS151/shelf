/** When you read a book, and how far you came with one that goes back on its shelf. */
import { Pencil } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import type { Library } from '../data/library';
import { change } from '../data/store';
import type { Copy, Reading, ReadStatus, Work } from '../data/types';
import { dated, LONG_AGO, MONTHS, saying, today, yesterday } from '../lib/reading';
import { Sheet } from './Sheet';

/** "Finished 24 December", to tap when that isn't right. */
export function ReadWhen({ mine }: { mine: Reading }) {
  const [open, setOpen] = useState(false);
  const [did, date] = mine.status === 'read' ? (['finished', mine.finished] as const) : (['begun', mine.begun] as const);
  const ask = did === 'finished' ? 'When did you finish it?' : 'When did you start it?';
  const pick = (date: string) => {
    setOpen(false);
    void change({ kind: 'reading', work: mine.work, [did]: date });
  };
  return (
    <>
      <button type="button" className="textlink readwhen" onClick={() => setOpen(true)}>
        {date ? `${did === 'finished' ? 'Finished' : 'Started'} ${dated(date)}` : ask}
        {date && <Pencil aria-label="Change the date" />}
      </button>
      {open && <Pick title={ask} date={date} onPick={pick} onClose={() => setOpen(false)} />}
    </>
  );
}

const YEARS = 80;

function Pick({ title, date = '', onPick, onClose }: { title: string; date?: string; onPick: (date: string) => void; onClose: () => void }) {
  const now = today();
  const [thisYear, thisMonth] = now.split('-').map(Number);
  const known = /^\d{4}(?:-\d\d)?$/.exec(date)?.[0] ?? '';
  const [year, setYear] = useState(known.slice(0, 4));
  const [month, setMonth] = useState(known.slice(5));
  const months = MONTHS.slice(0, Number(year) === thisYear ? thisMonth : 12);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <div className="chips">
          {[
            ['Today', now],
            ['Yesterday', yesterday()],
            ['Long ago', LONG_AGO],
          ].map(([label, day]) => (
            <button key={label} type="button" aria-pressed={date === day} onClick={() => onPick(day)}>
              {label}
            </button>
          ))}
        </div>
        <div className="fields">
          <label className="field">
            <span>Year</span>
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                if (!e.target.value || (Number(e.target.value) === thisYear && Number(month) > thisMonth)) setMonth('');
              }}
            >
              <option value="">Choose</option>
              {Array.from({ length: YEARS }, (_, n) => (
                <option key={n}>{thisYear - n}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Month, if you know it</span>
            <select value={month} disabled={!year} onChange={(e) => setMonth(e.target.value)}>
              <option value="">Not sure</option>
              {months.map((name, n) => (
                <option key={name} value={String(n + 1).padStart(2, '0')}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className="button" disabled={!year} onClick={() => onPick([year, month].filter(Boolean).join('-'))}>
          Save
        </button>
        {date && (
          <button type="button" className="textlink" onClick={() => onPick('')}>
            Remove the date
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------- back on the shelf */

let back: Work | undefined;
const listeners = new Set<() => void>();
const listen = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const ask = (work?: Work) => {
  back = work;
  listeners.forEach((l) => l());
};

/** A book you are reading goes back: have you finished it? Somebody who had borrowed it doesn't know. */
export function askHowFar(library: Library, copy: Copy) {
  if (copy.status === 'lent') return;
  const work = [copy.work, ...(copy.contents ?? [])].find((id) => library.reading(id)?.status === 'reading');
  // The page that this was on may be going away: that comes first.
  if (work) setTimeout(() => ask(library.works.get(work)), 300);
}

const ANSWERS: [string, ReadStatus?][] = [['Finished it', 'read'], ['Gave up', 'abandoned'], ['Still reading']];

export function HowFar({ library }: { library: Library }) {
  const work = useSyncExternalStore(listen, () => back);
  if (!work) return null;
  return (
    <Sheet title="Have you finished it?" onClose={() => ask()}>
      <div className="stack">
        <p>{work.title}</p>
        {ANSWERS.map(([label, status]) => (
          <button
            key={label}
            type="button"
            className={status === 'read' ? 'button' : 'button button--soft'}
            onClick={() => {
              if (status) void change({ kind: 'reading', work: work.id, ...saying(library.reading(work.id), status) });
              ask();
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
