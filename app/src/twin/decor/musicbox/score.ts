/**
 * Brahms' lullaby (Wiegenlied, opus 49 no. 4), set for the 22 teeth of a small comb:
 * the first eight bars in two voices, and a spring that has just enough left for them.
 */
const STEPS: Record<string, number> = { C: 0, D: 2, Eb: 3, F: 5, G: 7, Ab: 8, Bb: 10 };
/** Half tones, as a piano counts them. */
const key = (name: string) => STEPS[name.slice(0, -1)] + 12 * (Number(name.at(-1)) + 1);

/** The scale of E flat, from B flat 3 to B flat 6. */
export const TEETH = 'Bb3 C4 D4 Eb4 F4 G4 Ab4 Bb4 C5 D5 Eb5 F5 G5 Ab5 Bb5 C6 D6 Eb6 F6 G6 Ab6 Bb6'.split(' ').map(key);
export const pitch = (tooth: number) => 440 * 2 ** ((TEETH[tooth] - 69) / 12);

// Each note and how many beats it lasts. The tune starts one beat before the bar; the last note is late.
const TUNE = `G5 .5 G5 .5 | Bb5 1.5 G5 .5 G5 1 | Bb5 2 G5 .5 Bb5 .5 | Eb6 1 D6 1.5 C6 .5 | C6 1 Bb5 1 F5 .5 G5 .5
  | Ab5 1 F5 1 F5 .5 G5 .5 | Ab5 2 F5 .5 Ab5 .5 | D6 .5 C6 .5 Bb5 1 D6 1.5 | Eb6 1`;
const UNDER = `Eb4 1 G4 1 Bb4 1 | Eb4 1 G4 1 Bb4 1 | Eb4 1 G4 1 Ab4 1 | Bb3 1 F4 1 Ab4 1
  | D4 1 F4 1 Bb4 1 | Bb3 1 F4 1 Ab4 1 | D4 1 F4 1 Ab4 1 | Eb4 .24 G4 1`;

export interface Note {
  beat: number;
  tooth: number;
  loud: number;
}

function read(text: string, from: number, loud: number): Note[] {
  const words = text.split(/[\s|]+/);
  const out: Note[] = [];
  for (let n = 0, beat = from; n < words.length; beat += Number(words[n + 1]), n += 2) out.push({ beat, tooth: TEETH.indexOf(key(words[n])), loud });
  return out;
}

export const NOTES = [...read(TUNE, -1, 0.13), ...read(UNDER, 0, 0.075)].sort((a, b) => a.beat - b.beat);
export const LAST = NOTES.at(-1)!.beat;

const PACE = 2.75; // beats a second, freshly wound
const TIRED = 14.5; // the beat from which the spring runs down
const STILL = LAST + 0.12; // where it stops
const BRAKE = PACE / (2 * (STILL - TIRED));
const START = 0.6; // seconds before the first note
const LATE = (TIRED + 1) / PACE;

/** The beat after `t` seconds, counted from the first note. */
export function beatAt(t: number): number {
  if (t < 0) return -1 + PACE * (START / 2) * (Math.max(0, 1 + t / START) ** 2 - 1);
  if (t < LATE) return -1 + PACE * t;
  const s = Math.min(t - LATE, 1 / BRAKE);
  return TIRED + PACE * (s - (BRAKE * s * s) / 2);
}

/** And the other way round. */
export const timeOf = (beat: number) => (beat < TIRED ? (beat + 1) / PACE : LATE + (1 - Math.sqrt(Math.max(0, 1 - (beat - TIRED) / (STILL - TIRED)))) / BRAKE);

/** How fast it runs: 1 is freshly wound. */
export const speedAt = (t: number) => (t < 0 ? Math.max(0, 1 + t / START) : t < LATE ? 1 : Math.max(0, 1 - (t - LATE) * BRAKE));
