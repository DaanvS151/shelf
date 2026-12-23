/** Where something stands, in words. It leads to that shelf, where a ribbon points it out. */
import { ChevronRight } from 'lucide-react';
import type { Item } from '../data/types';
import { capital, inTheRoom, shelfFirst } from '../lib/text';
import { Link } from './Bits';

export function PlaceLink({ item, belongs }: { item: Item; /** It is somewhere else now. */ belongs?: boolean }) {
  const spot = capital([shelfFirst(item.where.shelf), item.where.spot].filter(Boolean).join(': ') || 'Exact spot not measured yet');
  const end = spot.lastIndexOf(' ') + 1; // the last word keeps the arrow with it
  return (
    <Link to={`/shelf/${item.shelf}?at=${item.id}`} className="where__shelf">
      <h2>
        {belongs ? `Belongs in ${inTheRoom(item.where.room)}` : item.where.room}, <span className="where__unit">{item.where.unit}</span>
      </h2>
      <p>
        {spot.slice(0, end)}
        <span className="where__end">
          {spot.slice(end)}
          <ChevronRight aria-hidden />
        </span>
      </p>
    </Link>
  );
}
