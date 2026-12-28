/** The picture that was looked at with the book lit up in it, drawn in one go, so that the light never runs behind the picture. */
import { put, type Point } from './plane';
import { middle, type Hint } from './told';
import type { Seen } from './work';

const SHARP = 2; // points of the screen for one of the page; more costs more than it shows
const ABOUT = 45; // mm on either side, when it isn't certain which one it is

/** `whole`: all of the picture in view, as for a photo; else it fills the screen as the video does. */
export function paint(canvas: HTMLCanvasElement, picture: ImageBitmap | undefined, { w, h }: { w: number; h: number }, seen: Seen, told: Hint, whole: boolean) {
  const { clientWidth: W, clientHeight: H } = canvas;
  const sharp = Math.min(SHARP, devicePixelRatio || 1);
  const [cw, ch] = [Math.round(W * sharp), Math.round(H * sharp)];
  if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
  const pen = canvas.getContext('2d');
  if (!pen || !W) return;
  const by = (whole ? Math.min : Math.max)(W / w, H / h);
  const [left, top] = [(W - w * by) / 2, (H - h * by) / 2];
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, W, H);
  if (picture) pen.drawImage(picture, left, top, w * by, h * by);
  const mark = 'n' in told ? seen.marks[told.n] : undefined;
  delete canvas.dataset.lit;
  if (!mark || told.is === 'aside') return;

  const on = (p: Point): Point => [left + p[0] * by, top + p[1] * by];
  const about = told.is === 'about';
  let shape = mark.shape.map(on);
  if (about && seen.plane) {
    const [x, y] = middle(shape);
    const one = put(seen.plane, 0, 0);
    const other = put(seen.plane, 100, 0);
    const wide = ((Math.hypot(other[0] - one[0], other[1] - one[1]) / 100) * by * Math.max(ABOUT, Math.min(150, mark.off)));
    const tall = Math.max(...shape.map((p) => Math.abs(p[1] - y))) + wide / 3;
    const broad = Math.max(...shape.map((p) => Math.abs(p[0] - x))) + wide;
    shape = [[x - broad, y - tall], [x + broad, y - tall], [x + broad, y + tall], [x - broad, y + tall]];
  }
  canvas.dataset.lit = shape.map((p) => p.map(Math.round).join()).join(' ');
  const book = () => {
    shape.forEach(([x, y], n) => (n ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    pen.closePath();
  };
  // Everything else in the shade.
  pen.beginPath();
  pen.rect(left, top, w * by, h * by);
  book();
  pen.fillStyle = `rgb(6 12 17 / ${about ? 0.42 : 0.6})`;
  pen.fill('evenodd');
  pen.lineJoin = 'round';
  pen.beginPath();
  book();
  pen.strokeStyle = 'rgb(255 214 130 / 0.35)';
  pen.lineWidth = 9;
  pen.stroke();
  pen.strokeStyle = '#ffd682';
  pen.lineWidth = about ? 2 : 3;
  if (about) pen.setLineDash([7, 6]);
  pen.stroke();
  pen.setLineDash([]);

  // From across the room a book is no more than a few points: a ring round it is seen at once.
  const [x, y] = middle(shape);
  const size = Math.max(...shape.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  if (about || size > 46) return;
  const beat = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  pen.beginPath();
  pen.arc(x, y, size + 14 + 4 * beat, 0, 2 * Math.PI);
  pen.strokeStyle = `rgb(255 214 130 / ${0.55 + 0.35 * beat})`;
  pen.lineWidth = 2.5;
  pen.stroke();
}
