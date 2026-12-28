/** What we have of a series that somebody typed, and what to look for: short enough to read in a shop. */
import { ChevronDown, ChevronRight, Heart } from 'lucide-react';
import { useState } from 'react';
import type { Library } from '../data/library';
import { changeWithUndo } from '../data/store';
import type { Id, Series, Volume } from '../data/types';
import { takeOffList } from '../lib/listing';
import { stockLine } from '../lib/stock';
import { volumeNumber } from '../lib/text';
import { wished } from '../lib/wishes';
import { Link, VolumeShelf } from './Bits';
import { toast } from './Toasts';

/** Puts a volume that isn't here on the wish list, or takes it off. */
export function WishHeart({ library, series, volume: { title }, volume }: { library: Library; series: Series; volume: Volume }) {
  const authors = library.writersOf(series, volume);
  const listed = wished(library, { title, author: authors[0] });
  const wish = () => {
    const undo = changeWithUndo({ kind: 'wish', title, authors, series: series.id });
    toast(`${title} is on the wish list`, { action: { label: 'Undo', run: () => void undo() } });
  };
  return (
    <button type="button" className="round round--named heart" aria-pressed={Boolean(listed)} aria-label={listed ? `Take ${title} off the wish list` : `Add ${title} to the wish list`} onClick={() => (listed ? takeOffList(listed) : wish())}>
      <Heart aria-hidden />
      <small aria-hidden>{listed ? 'On list' : 'Wish'}</small>
    </button>
  );
}

const FEW = 6; // with two more there is no use in folding them
/** The series of which all were shown; kept for when they come back from its page. */
let unfolded: Id | undefined;

export function SeriesFound({ library, series }: { library: Library; series: Series }) {
  const [open, setOpen] = useState(unfolded);
  const { missing } = library.stock(series);
  const shown = open === series.id || missing.length <= FEW + 2 ? missing : missing.slice(0, FEW);
  return (
    <section className="lacking" aria-label={series.name}>
      <Link to={`/series/${series.id}`} className="seriescard">
        <VolumeShelf library={library} series={series} limit={24} />
        <b>
          {series.name} <ChevronRight aria-hidden />
        </b>
        <span>{stockLine(library, series)}</span>
      </Link>
      {!series.partial && missing.length > 0 && (
        <ul aria-label="Not here">
          {shown.map((volume) => (
            <li key={volume.title} data-volume={volume.title}>
              <span className="volume__number">{volume.number !== undefined && volumeNumber(volume.number)}</span>
              <span>{volume.title}</span>
              <WishHeart library={library} series={series} volume={volume} />
            </li>
          ))}
        </ul>
      )}
      {shown.length < missing.length && (
        <button type="button" className="results__more" onClick={() => setOpen((unfolded = series.id))}>
          {missing.length - shown.length} more to look for <ChevronDown aria-hidden />
        </button>
      )}
    </section>
  );
}
