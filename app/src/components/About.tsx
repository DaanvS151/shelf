/** A text about a book or an author from an open database, cut short until somebody reads on. */
import { useState } from 'react';
import { prose } from '../lib/text';

export function About({ text, lines = 7 }: { text: string; lines?: number }) {
  const [all, setAll] = useState(false);
  const long = text.length > lines * 60;
  return (
    <div className="about">
      <p className={all || !long ? '' : 'is-cut'} style={{ WebkitLineClamp: lines }}>
        {prose(text).map((part, n) => (part.italic ? <i key={n}>{part.text}</i> : part.text))}
      </p>
      {long && !all && (
        <button type="button" className="textlink" onClick={() => setAll(true)}>
          Read on
        </button>
      )}
    </div>
  );
}
