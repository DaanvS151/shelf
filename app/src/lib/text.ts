/** Small bits of wording. */

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** "today", "yesterday", "12 Dec", "3 Mar 2024" */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return date.getFullYear() === now.getFullYear() ? day.format(date) : dayYear.format(date);
}

/** "8", "2.5": volume numbers without a trailing ".0" */
export const volumeNumber = (n: number) => String(Math.round(n * 10) / 10);

/** 0, 1.5 → "3 and 4", "1, 2 and 5", "1 to 4" for a run */
export function numbers(list: number[]): string {
  const sorted = [...list].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    if (j - i >= 2) runs.push(`${volumeNumber(sorted[i])} to ${volumeNumber(sorted[j])}`);
    else for (let k = i; k <= j; k++) runs.push(volumeNumber(sorted[k]));
    i = j + 1;
  }
  return runs.length < 2 ? (runs[0] ?? '') : `${runs.slice(0, -1).join(', ')} and ${runs.at(-1)}`;
}

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];

/** "middle section, fourth shelf from the top, left half" → "middle, 4th shelf, left half" */
export const brief = (shelf: string) =>
  shelf
    .replace(' section', '')
    .replace(' shelf from the top', ' shelf')
    .replace(/\b[a-z]+\b/g, (word) => (NTH.includes(word) ? ordinal(NTH.indexOf(word) + 1) : word));
