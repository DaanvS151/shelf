/** An ornament as an object: turn it with a finger, tap it and see. */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../data/types';
import { picture } from '../api';
import { specOf } from '../twin/decor';
import { Figure as Stage } from '../twin/decor/figure';

export default function Figure({ item, name }: { item: Item; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'waiting' | 'ready' | 'none'>('waiting');
  const [line, setLine] = useState<string>();
  useEffect(() => {
    const spec = specOf(item);
    if (!spec || !canvas.current) return setState('none');
    try {
      const hour = new Date().getHours();
      const stage = new Stage(canvas.current, spec, { say: setLine, ready: () => setState('ready') }, hour >= 7 && hour < 18 ? 'day' : 'evening');
      return () => stage.dispose();
    } catch {
      setState('none'); // no 3D here: its photo will do
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.label]);
  if (state === 'none') return item.image ? <img className="figure__photo" src={picture(item.image, 240)} alt="" /> : null;
  return (
    <div className={`figure${state === 'ready' ? ' is-ready' : ''}`}>
      <canvas ref={canvas} role="button" tabIndex={0} aria-label={`${name}. Tap it.`} />
      <p role="status">{line}</p>
    </div>
  );
}
