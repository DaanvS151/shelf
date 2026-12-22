/** What a bookcase nobody has modelled is made of, as its photo shows it. */
import { bytes, picture } from '../api';
import type { Point, Unit } from '../data/types';
import { bounds, project } from '../lib/geometry';

export type Colour = [red: number, green: number, blue: number];

const brightness = ([r, g, b]: Colour) => 0.21 * r + 0.72 * g + 0.07 * b;

/** From the colours of its boards. A photo is too yellow, or too dark, for more than the kind of bookcase. */
export function kindOf(colours: Colour[]): string {
  if (!colours.length) return 'white';
  const sorted = [...colours].sort((a, b) => brightness(a) - brightness(b));
  const middle = sorted.slice(Math.floor(sorted.length * 0.4), Math.ceil(sorted.length * 0.6)); // a book or a bit of wall in between doesn't count
  const [r, g, b] = [0, 1, 2].map((n) => middle.reduce((sum, c) => sum + c[n], 0) / middle.length);
  const light = brightness([r, g, b]);
  const strong = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 1);
  if (light < 45 || (light < 75 && strong < 0.45)) return 'painted-black';
  if (strong > 0.4 && r > g && g > b) return light < 80 ? 'dark-wood' : 'pine';
  return light < 100 ? 'grey' : 'white';
}

/** Where its boards are: half a board outside every opening. */
export const boardsOf = ({ compartments }: Unit): Point[] =>
  compartments.flatMap(({ polygon }) => {
    const [x0, y0, x1, y1] = bounds(polygon);
    return [0.2, 0.35, 0.5, 0.65, 0.8].flatMap((t): Point[] => {
      const [x, y] = [x0 + t * (x1 - x0), y0 + t * (y1 - y0)];
      return [[x0 - 9, y], [x1 + 9, y], [x, y0 - 9], [x, y1 + 9]];
    });
  });

/** The style it was given, or what the photo says when that is only the usual one of a new place. */
export async function styleOf(unit: Unit, signal: AbortSignal): Promise<string> {
  const { appearance, photo } = unit;
  if (!photo || (appearance?.style && appearance.style !== 'painted-white')) return appearance?.style ?? 'white';
  try {
    const width = Math.min(photo.width, 600);
    const image = await createImageBitmap(await bytes(picture(photo.image, 400), signal), { resizeWidth: width });
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0);
    image.close();
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    const colours = boardsOf(unit).flatMap((at): Colour[] => {
      const [x, y] = project(photo.fromFace, at).map((v) => Math.round((v * canvas.width) / photo.width));
      const n = (y * canvas.width + x) * 4;
      return x >= 0 && y >= 0 && x < canvas.width && y < canvas.height ? [[data[n], data[n + 1], data[n + 2]]] : [];
    });
    return kindOf(colours);
  } catch {
    signal.throwIfAborted();
    return 'white'; // without its photo it is as plain as it was
  }
}
