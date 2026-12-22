/** The white air freshener as it stands on the shelf: a domed plastic case with an oval outline and a small deep window. */
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, TorusGeometry } from 'three';
import { mix, shaded, smooth, type Kit, type Shade } from '../kit';
import { join } from '../musicbox/shapes';

/** Two edges that meet in a corner of this radius; below zero is inside. */
const corner = (a: number, b: number, r: number) => Math.min(-r, Math.max(a, b)) + Math.hypot(Math.max(a + r, 0), Math.max(b + r, 0));

type Outline = (x: number, y: number) => number;

/** A slot with round ends. */
const slot = (low: number, high: number, r: number): Outline => (x, y) => Math.hypot(x, y - Math.min(high, Math.max(low, y))) - r;

export interface Case {
  shell: BufferGeometry;
  /** What sprays: the white head of the can, and its stem. */
  head: BufferGeometry;
  /** The red part above it. */
  lens: BufferGeometry;
  /** The middle of the hole the mist comes from. */
  mouth: [y: number, z: number];
}

const FOOT = 0.003;
const ROUND = 0.0075;

export function casing(w: number, h: number, d: number): Case {
  // Shares of the height as measured in the photo.
  const middle = 0.76 * h;
  const window = slot(0.732 * h, 0.788 * h, 0.142 * w);
  const hole = slot(0.725 * h, 0.75 * h, 0.09 * w);
  const half = (y: number) => (w / 2) * (1 - (0.05 * y) / h);
  const dome = 0.045 * h;
  const big = ((w / 2) ** 2 + dome ** 2) / (2 * dome);
  const outline: Outline = (x, y) => corner(corner(Math.abs(x) - half(y), FOOT - y, 0.115 * w), Math.hypot(x, y - h + big) - big, 0.045 * w);
  /** The front is slightly round, and falls back towards the top. */
  const face = (x: number, y: number) => d / 2 - 0.0042 * (x / (w / 2)) ** 2 - 0.005 * smooth(0.8 * h, h, y) ** 2 - 0.0012 * smooth(0.3 * h, 0, y);

  const reach = (a: number, shape: Outline) => {
    let [near, far] = [0, h];
    for (let n = 0; n < 24; n++) {
      const r = (near + far) / 2;
      if (shape(Math.cos(a) * r, middle + Math.sin(a) * r) < 0) near = r;
      else far = r;
    }
    return near;
  };
  const angles = around(96, (a) => {
    const r = reach(a, outline);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

  const position: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const put = (x: number, y: number, z: number, tone: number, open: number) => {
    position.push(x, y, z);
    uv.push(x / w + 0.5, y / h);
    colour.push(tone, tone, tone, open);
  };
  const index: number[] = [];
  const count = angles.length;
  let rings = 0;
  const ring = (how: (a: number) => [r: number, z: (x: number, y: number) => number, tone: number, open: number]) => {
    for (const a of angles) {
      const [r, z, tone, open] = how(a);
      const [x, y] = [Math.cos(a) * r, middle + Math.sin(a) * r];
      put(x, y, z(x, y), tone, open);
    }
    if (rings++) {
      const from = position.length / 3 - 2 * count;
      for (let i = 0; i < count; i++) {
        const [a, b] = [from + i, from + ((i + 1) % count)];
        index.push(a, a + count, b, b, a + count, b + count);
      }
    }
  };
  const under = (deep: number) => (x: number, y: number) => face(x, y) - deep;
  const deep = 0.0072;
  // From the back of the dark hole outwards, over the front and round the edge to the back.
  ring((a) => [reach(a, hole), under(0.028), 0.05, 0.1]);
  ring((a) => [reach(a, hole), under(deep + 0.0012), 0.16, 0.2]);
  ring((a) => [reach(a, hole) + 0.0003, under(deep), 0.9, 0.5]);
  ring((a) => [mix(reach(a, hole), reach(a, window), 0.3), under(deep * 0.86), 1, 0.58]);
  ring((a) => [mix(reach(a, hole), reach(a, window), 0.72), under(deep * 0.42), 1, 0.76]);
  ring((a) => [reach(a, window) - 0.0006, under(0.0013), 1, 0.9]);
  ring((a) => [reach(a, window) + 0.0004, under(0.0003), 1, 1]);
  ring((a) => [reach(a, window) + 0.0016, under(0), 1, 1]);
  const inner: Outline = (x, y) => outline(x, y) + ROUND;
  for (const t of [0.25, 0.5, 0.75, 1]) ring((a) => [mix(reach(a, window) + 0.0016, reach(a, inner), t), under(0), 1, 1]);
  for (let n = 1; n <= 6; n++) {
    const turn = (n / 6) * (Math.PI / 2);
    const inset = ROUND * (1 - Math.sin(turn));
    ring((a) => {
      const edge = reach(a, inner);
      const z = face(Math.cos(a) * edge, middle + Math.sin(a) * edge) - ROUND * (1 - Math.cos(turn));
      return [reach(a, (x, y) => outline(x, y) + inset), () => z, 1, 1];
    });
  }
  ring((a) => [reach(a, outline), () => 0, 1, 0.95]);
  ring((a) => [reach(a, outline), () => -d / 2 + 0.002, 1, 0.8]);
  ring((a) => [reach(a, (x, y) => outline(x, y) + 0.002), () => -d / 2, 1, 0.7]);
  put(0, middle, -d / 2, 1, 0.6);
  put(0, middle, face(0, middle) - 0.028, 0.04, 0.1);
  const [back, dark] = [position.length / 3 - 2, position.length / 3 - 1];
  for (let i = 0; i < count; i++) {
    const last = (rings - 1) * count;
    index.push(last + i, back, last + ((i + 1) % count), i, (i + 1) % count, dark);
  }
  const shell = new BufferGeometry();
  shell.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  shell.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  shell.setIndex(index);
  shell.computeVertexNormals();
  shell.setAttribute('color', new BufferAttribute(new Float32Array(colour), 4));

  const feet = [-1, 1].map((side) => {
    const foot = new BoxGeometry(w * 0.15, FOOT + 0.002, d * 0.6);
    foot.translate(side * w * 0.3, (FOOT + 0.002) / 2, 0);
    foot.getAttribute('uv').array.fill(0.02); // a smooth corner of the picture: no name on the feet
    return plain(foot, '#d8d5cc', 0.7);
  });

  // The head of the can, low in the window, with the red part above it.
  const front = face(0, middle) - 0.0105;
  const y = 0.733 * h;
  const wide = 0.105 * w;
  const block = new BoxGeometry(wide, wide * 1.05, 0.007);
  block.translate(0, y, front - 0.0035);
  const collar = new TorusGeometry(wide * 0.29, wide * 0.05, 6, 22);
  collar.translate(0, y, front);
  const bore = new CircleGeometry(wide * 0.09, 12);
  bore.translate(0, y, front + 0.0002);
  const stem = new BoxGeometry(wide * 0.6, wide * 0.9, 0.005);
  stem.translate(0, y - wide * 0.95, front - 0.005);
  const lens = new BoxGeometry(wide * 0.88, wide * 0.95, 0.007);
  lens.translate(0, y + wide * 1.02, front - 0.0042);
  return {
    shell: join(shell, ...feet),
    head: join(plain(block, '#f4f2ec', 0.85), plain(collar, '#d3d0c7', 0.75), plain(bore, '#6d6862', 0.6), plain(stem, '#e6e3da', 0.5)),
    lens,
    mouth: [y, front],
  };
}

/** One colour all over. */
function plain(shape: BufferGeometry, tint: Shade, open: number): BufferGeometry {
  return shaded(shape, () => [tint, open]);
}

/** Directions from the middle, closer together where the edge bends. */
function around(count: number, edge: (a: number) => [number, number]): number[] {
  const fine = 720;
  const points = Array.from({ length: fine }, (_, n) => edge((n / fine) * Math.PI * 2));
  const heading = (n: number) => {
    const [a, b] = [points[n % fine], points[(n + 1) % fine]];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  const sum = [0];
  for (let n = 0; n < fine; n++) {
    const bend = Math.abs(Math.sin(heading(n + 1) - heading(n)));
    sum.push(sum[n] + 1 / fine + bend * 0.07);
  }
  const out: number[] = [];
  for (let n = 0, i = 0; n < count; n++) {
    const goal = (n / count) * sum[fine];
    while (sum[i + 1] < goal) i++;
    out.push(((i + (goal - sum[i]) / (sum[i + 1] - sum[i])) / fine) * Math.PI * 2);
  }
  return out;
}

/** The oval line and the raised name, as a grey picture of heights. */
export const relief = (w: number) => (pen: CanvasRenderingContext2D) => {
  const [W, H] = [pen.canvas.width, pen.canvas.height];
  pen.fillStyle = '#808080';
  pen.fillRect(0, 0, W, H);
  const oval = (grow: number, tone: string, line: number) => {
    const r = (0.244 * w + grow) * (W / w);
    const [top, low] = [(1 - 0.779) * H, (1 - 0.274) * H];
    pen.strokeStyle = tone;
    pen.lineWidth = line * (W / w);
    pen.beginPath();
    pen.arc(W / 2, top, r, Math.PI, 0);
    pen.arc(W / 2, low, r, 0, Math.PI);
    pen.closePath();
    pen.stroke();
  };
  oval(0.0013, 'rgba(160,160,160,0.6)', 0.0018);
  oval(0.0013, 'rgba(190,190,190,0.7)', 0.0008);
  oval(-0.0002, 'rgba(90,90,90,0.6)', 0.002);
  oval(-0.0002, 'rgba(50,50,50,0.8)', 0.001);
  pen.save();
  pen.translate(W / 2, (1 - 0.272) * H);
  pen.scale(0.84, 1);
  pen.font = `800 ${0.046 * H}px "Instrument Sans Variable", "Arial Narrow", Arial, sans-serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.lineJoin = 'round';
  for (const [line, tone] of [[5, 'rgba(150,150,150,0.35)'], [3, 'rgba(170,170,170,0.5)'], [1, 'rgba(205,205,205,0.8)']] as const) {
    pen.lineWidth = line;
    pen.strokeStyle = tone;
    pen.strokeText('Mortein', 0, 0);
  }
  pen.fillStyle = '#c4c4c4';
  pen.fillText('Mortein', 0, 0);
  pen.restore();
};

/** White plastic that has stood on a shelf for years. */
export function yellowed(kit: Kit) {
  return kit.drawn(128, 304, (pen) => {
    const [W, H] = [pen.canvas.width, pen.canvas.height];
    pen.fillStyle = '#e2dfd7';
    pen.fillRect(0, 0, W, H);
    const stain = (x: number, y: number, r: number, much: number, tone = '196,150,84') => {
      const fall = pen.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W);
      fall.addColorStop(0, `rgba(${tone},${much})`);
      fall.addColorStop(1, `rgba(${tone},0)`);
      pen.fillStyle = fall;
      pen.fillRect(0, 0, W, H);
    };
    stain(0.5, 0.45, 0.55, 0.09, '232,214,160');
    stain(0.28, 0.78, 0.16, 0.22);
    stain(0.33, 0.84, 0.1, 0.3);
    stain(0.74, 0.79, 0.12, 0.14);
    stain(0.26, 0.4, 0.09, 0.14);
    stain(0.92, 0.66, 0.1, 0.12);
    stain(0.5, 1.02, 0.7, 0.16, '120,112,100');
    stain(0.36, 0.42, 0.012, 0.8, '90,70,50');
    stain(0.7, 0.52, 0.01, 0.5, '90,70,50');
  });
}
