import { Maximize2, MapPin } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Box, Photo } from '../data/types';
import { useMeasure } from '../lib/hooks';

/**
 * Shows one spine cut out of the compartment photo — purely with CSS
 * (background-size/position computed from the box), no image processing.
 * The surrounding shelf stays visible but dimmed, so the reviewer keeps context.
 * `rotation` turns vertical spines so their text reads left-to-right.
 */
export function SpineCrop({
  photo,
  box,
  rotation = 0,
  where,
  onOpen,
}: {
  photo: Photo;
  box: Box;
  rotation?: 0 | 90 | -90;
  where: string;
  onOpen?: () => void;
}) {
  const [ref, { width: W, height: H }] = useMeasure<HTMLButtonElement>();
  const turned = rotation !== 0;
  // layer size before rotation: swapped when the layer is turned
  const LW = turned ? H : W;
  const LH = turned ? W : H;

  const [x0, y0, x1, y1] = box;
  const bw = x1 - x0;
  const bh = y1 - y0;
  // fit the spine with breathing room (the meta row sits along the bottom edge)
  const marginX = turned ? 46 : 22;
  const marginY = turned ? 22 : 46;
  const s = LW && LH ? Math.min((LW - 2 * marginX) / bw, (LH - 2 * marginY) / bh, 1.4) : 0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const offX = LW / 2 - cx * s;
  const offY = LH / 2 - cy * s - (turned ? 0 : 8);

  const layer: CSSProperties = {
    width: LW,
    height: LH,
    backgroundImage: `url(${photo.src})`,
    backgroundSize: `${photo.width * s}px ${photo.height * s}px`,
    backgroundPosition: `${offX}px ${offY}px`,
    transform: `translate(-50%, -50%)${turned ? ` rotate(${rotation}deg)` : ''}`,
  };
  const hl: CSSProperties = {
    left: offX + x0 * s - 3,
    top: offY + y0 * s - 3,
    width: bw * s + 6,
    height: bh * s + 6,
  };

  return (
    <button ref={ref} type="button" className="spine" onClick={onOpen} aria-label={`Inspect the photo: ${where}`}>
      {s > 0 && (
        <div className="spine__layer" style={layer}>
          <div className="spine__box" style={hl} />
        </div>
      )}
      <div className="spine__meta">
        <span className="spine__where">
          <MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
          {where}
        </span>
        <span className="spine__zoom" aria-hidden="true">
          <Maximize2 size={15} />
        </span>
      </div>
    </button>
  );
}
