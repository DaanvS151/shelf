/** Where somebody looks in a room that is a picture: so far and no further, softly, and nearer when they want to read. Angles in degrees. */
import type { RoomFile } from './pack';
import { clamp } from './turn';

export interface Gaze {
  lon: number;
  lat: number;
  /** 1 the room as you come in; higher is nearer. */
  zoom: number;
}

export type Span = RoomFile['span'];
/** What the rooms reach, for as long as this one isn't there yet. */
export const USUAL: Span = { lon: [-62, 62], lat: [-42, 40] };
export const NEAREST = 4.5; // books on the far shelves are as wide as a finger can point at, more or less
const DEG = 180 / Math.PI;
const WIDE = 52; // degrees from left to right as you come in, on a phone held upright
const CLOSE = 30; // and when you stand before a shelf
const slope = (degrees: number) => Math.tan(degrees / DEG);

/** Pixels for a slope of 1, as you come in: wide, but never past the edge of the picture. */
export const focal = (width: number, height: number, { lon, lat }: Span = USUAL) =>
  Math.max(width > height ? 0 : width / 2 / slope(WIDE / 2), height / 2 / slope((lat[1] - lat[0]) / 2 - 0.4), width / 2 / slope((lon[1] - lon[0]) / 2 - 4));

/** The zoom at which a shelf so far away can be read, more or less: further off a little closer. */
export function closer(width: number, height: number, span: Span, far: number): number {
  const f = width / 2 / slope(CLOSE / 2);
  const reads = (8 * far) / 0.025; // eight pixels for a book of usual thickness
  return clamp(Math.min(f * 1.7, Math.max(f, reads)) / focal(width, height, span), 1.65, NEAREST);
}

/** How far you can look from here: the corners of the screen reach further to the side when you look up or down. */
export function edges({ lon, lat }: Span, width: number, height: number, zoom: number, at = 0, f = focal(width, height, { lon, lat }) * zoom): { lon: [number, number]; lat: [number, number] } {
  const inside = ([a, b]: [number, number], half: number): [number, number] => (b - a > 2 * half ? [a + half, b - half] : [(a + b) / 2, (a + b) / 2]);
  const up = inside(lat, Math.atan(height / 2 / f) * DEG);
  const tilt = Math.abs(clamp(at, ...up)) / DEG;
  const ahead = Math.cos(tilt) - (Math.sin(tilt) * height) / 2 / f;
  return { lat: up, lon: inside(lon, Math.min(80, Math.atan2(width / 2 / f, Math.max(0.05, ahead)) * DEG)) };
}

export function held(g: Gaze, span: Span, width: number, height: number): Gaze {
  const zoom = clamp(g.zoom, 1, NEAREST);
  const e = edges(span, width, height, zoom, g.lat);
  return { zoom, lon: clamp(g.lon, ...e.lon), lat: clamp(g.lat, ...e.lat) };
}

/** Past an edge it still gives, less and less: 6 degrees at the most. */
export const gives = (v: number, [low, high]: [number, number], most = 6) => {
  const over = v < low ? v - low : v > high ? v - high : 0;
  return over ? clamp(v, low, high) + Math.sign(over) * most * (1 - Math.exp(-Math.abs(over) / (most * 2.2))) : v;
};
/** The other way: what was pulled to get so far. */
export const pulled = (v: number, [low, high]: [number, number], most = 6) => {
  const over = v < low ? v - low : v > high ? v - high : 0;
  return over ? clamp(v, low, high) - Math.sign(over) * most * 2.2 * Math.log(Math.max(0.02, 1 - Math.abs(over) / most)) : v;
};
