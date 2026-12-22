/** Photos that are being read while somebody looks at something else, and the way back to them. */
import { ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { api, picture } from '../api';
import type { Library } from '../data/library';
import { useLoad } from '../lib/hooks';
import { capital } from '../lib/text';
import { Link } from './Bits';
import { WAITING } from './ReadPhoto';

const EVERY = import.meta.env.MODE === 'demo' ? 1500 : 4000;

export function Reading({ library }: { library: Library }) {
  const { data: scan, reload } = useLoad(async () => {
    const going = (await api.scans()).find((s) => s.status === 'processing');
    return going && api.scan(going.id);
  }, [library.data.revision]);
  const busy = scan?.status === 'processing';
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(reload, EVERY);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  if (!busy) return null;
  const photos = scan.captures ?? [];
  const read = photos.filter((c) => c.status === 'done' || c.status === 'failed').length;
  const now = photos.find((c) => c.status === 'reading') ?? photos.at(-1);
  const place = scan.overview ? library.units.get(photos.find((c) => c.unit)?.unit ?? '') : undefined;
  const line = now?.waiting ? WAITING : read === photos.length ? 'Nearly there' : photos.length > 1 ? `${read} of ${photos.length} ${place ? 'shelves' : 'photos'} read` : 'This takes a minute or two';
  return (
    <Link to={`/scan/${scan.id}`} className="ask">
      {now && <img className="ask__photo is-busy" src={picture(now.image, 56)} alt="" />}
      <span className="ask__text">
        <b>Reading {place ? capital(place.name) : 'your photos'}</b>
        <span>{line}</span>
      </span>
      <ChevronRight aria-hidden />
    </Link>
  );
}
