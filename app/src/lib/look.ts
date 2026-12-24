/** How the app is dressed on this phone: one of a few designs, each by day and by night. What a design is, stands in styles/looks/<key>.css. */
import { keep } from './keep';

export const LOOKS = [
  { key: '', name: 'Rooftops', line: 'An old town from an attic window' },
  { key: 'lamplight', name: 'Lamplight', line: 'A reading room with a fire going' },
  { key: 'garden', name: 'Garden', line: 'Among proteas, by a glasshouse' },
  { key: 'paper', name: 'Paper', line: 'A pop-up book of old stories' },
  { key: 'karoo', name: 'Karoo', line: 'Koppies and a windmill at dusk' },
  { key: 'simple', name: 'Simple', line: 'Calm and plain, only the books' },
] as const;

export const lookNow = (): string => LOOKS.find(({ key }) => key === keep.get('look'))?.key ?? '';

/** Puts on what was chosen. */
export function dress() {
  const { dataset } = document.documentElement;
  dataset.look = lookNow() || 'study';
  const theme = keep.get('theme');
  if (theme) dataset.theme = theme;
  else delete dataset.theme;
  // The bar of the browser has the colour of the top of the page.
  const wall = getComputedStyle(document.documentElement).getPropertyValue('--wall').trim();
  const [day, night] = /^light-dark\((.*?),\s*(.*)\)$/.exec(wall)?.slice(1) ?? [wall, wall];
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? night : day);
}
