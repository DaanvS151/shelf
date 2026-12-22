/** An ornament as an object: turn it with a finger, tap it and see. */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../data/types';
import { picture } from '../api';
import { specOf } from '../twin/decor';
import { Figure as Stage } from '../twin/decor/figure';

export default function Figure({ item, name }: { item: Item; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'waiting' | 'ready' | 'none'>('waiting');
  const [line, setLine] = useState<string>();
  useEffect(() => {
    const spec = specOf(item);
    if (!spec || !box.current) return setState('none');
    const canvas = document.createElement('canvas'); // one for each: a used one can't be drawn on again
    canvas.role = 'button';
    canvas.tabIndex = 0;
    canvas.ariaLabel = `${name}. Tap it.`;
    try {
      const hour = new Date().getHours();
      const stage = new Stage(canvas, spec, { say: setLine, ready: () => setState('ready') }, hour >= 7 && hour < 18 ? 'day' : 'evening');
      box.current.prepend(canvas);
      return () => {
        stage.dispose();
        canvas.remove();
      };
    } catch {
      setState('none'); // no 3D here: its photo will do
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.label]);
  if (state === 'none') return item.image ? <img className="figure__photo" src={picture(item.image, 240)} alt="" /> : null;
  return (
    <div className={`figure${state === 'ready' ? ' is-ready' : ''}`} ref={box}>
      <p role="status">{line}</p>
    </div>
  );
}
