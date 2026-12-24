/** A text as Pocket TTS wants it, and the pieces of words it knows, as sherpa-onnx cuts them. */

import { PASSAGE as MOST } from '../../lib/passage';

/** The nearest thing the model has read: no curly quotes, few accents. */
const PLAIN: Record<string, string> = { '‘': "'", '’': "'", 'ʼ': "'", '“': '"', '”': '"', '„': '"', '«': '"', '»': '"', '…': '...', '–': '—' };

/** A sentence that is too long, cut at a comma or else between two words. */
function cut(sentence: string): string[] {
  if (sentence.length <= MOST) return [sentence];
  const comma = Math.max(...[', ', '; ', ': ', '— '].map((mark) => sentence.lastIndexOf(mark, MOST - 2)));
  const at = comma > 0 ? comma + 1 : sentence.lastIndexOf(' ', MOST);
  const end = at > 0 ? at : MOST;
  return [sentence.slice(0, end), ...cut(sentence.slice(end).trim())];
}

/** The model reads the Latin alphabet. Over another one, or over emoji, it babbles for a minute. */
const FOREIGN = /(?=[\u0370-\u{10ffff}])(?!\p{Script=Latin})[\p{L}\p{M}\p{So}\p{Sk}\p{Cs}]|[\u200d\ufe0f]/gu;
const LIST_MARK = /(?:^|(?<=[.!?:;] ))[-–—•] /g;
/**
 * "Yes. It is there." The model often swallows a word that stands by itself before it goes on, and with it the answer:
 * "Yes" was lost 7 times out of 18, and with a comma behind it never. Before a colon or a dash it happens too, and also with a
 * few words together.
 */
const FIRST_WORD = /^(?![^\p{L}\p{N}]?(?:Mrs?|Ms|Dr|St|Prof)\.)([^\p{L}\p{N}]?\p{L}{2,})[.!](?=\s)/u;
const SHORT_START = /^([^.,!?;:…–—]{1,30}?)(?:\s*[:;–—]|\s+-)+(?=\s)/;

const WORD = /[\p{L}\p{M}]+(?:['’](?:d|ll|m|ve)(?![\p{L}\p{M}]))?/gu;
/** The text as the model should read it aloud, as `spelled` in pocket.py does. "Vimes" it says like "memes". */
export const spelled = (text: string, says: Record<string, string>): string => text.replace(WORD, (word) => says[word.replace('’', "'")] ?? word);

/** What is said in one go each, as many whole sentences as fit: with a capital and a full stop, or the model drops the first word or garbles the last. */
export function passages(text: string): string[] {
  const parts: string[] = [];
  for (const sentence of text.replace(FOREIGN, ' ').replace(/\s+/g, ' ').trim().replace(LIST_MARK, '').split(/(?<=[.!?…]["')”’]?) /)) {
    for (const piece of cut(sentence)) {
      const last = parts.at(-1);
      if (last !== undefined && last.length + piece.length < MOST) parts[parts.length - 1] = `${last} ${piece}`;
      else parts.push(piece);
    }
  }
  return parts
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .map((part) => part.replace(FIRST_WORD, '$1,').replace(SHORT_START, '$1,'))
    .map((part) => {
      const start = part.search(/[\p{L}\p{N}]/u);
      const text = part.slice(0, start) + part[start].toUpperCase() + part.slice(start + 1);
      const words = text.replace(/[\s,;:–—-]+$/, '');
      return /[.!?…]["')”’]?$/.test(words) ? words : `${words}.`;
    });
}

export class Pieces {
  private readonly known = new Map<string, number>();
  private readonly longest: number;

  constructor(
    pieces: string[],
    private readonly scores: number[],
  ) {
    pieces.forEach((piece, id) => this.known.set(piece, id));
    this.longest = Math.max(...pieces.map((p) => p.length));
  }

  /** The likeliest row of pieces, worked out from the end. */
  of(text: string): number[] {
    let whole = '';
    for (const letter of text) whole += letter === ' ' || this.known.has(letter) ? letter : (PLAIN[letter] ?? this.near(letter));
    whole = whole.replaceAll(' ', '▁');
    if (!whole.startsWith('▁')) whole = `▁${whole}`;
    const best = new Float64Array(whole.length + 1);
    const next: { to: number; ids: number[] }[] = [];
    for (let i = whole.length - 1; i >= 0; i--) {
      best[i] = -Infinity;
      for (let to = i + 1; to <= Math.min(whole.length, i + this.longest); to++) {
        const id = this.known.get(whole.slice(i, to));
        if (id === undefined || Math.fround(this.scores[id] + best[to]) <= best[i]) continue;
        best[i] = Math.fround(this.scores[id] + best[to]);
        next[i] = { to, ids: [id] };
      }
      if (next[i]) continue;
      // A letter it doesn't know goes in bytes; one of two halves together.
      const letter = whole.codePointAt(i)!;
      const to = i + (letter > 0xffff ? 2 : 1);
      best[i] = best[to];
      next[i] = { to, ids: [...new TextEncoder().encode(String.fromCodePoint(letter))].map((b) => this.known.get(`<0x${b.toString(16).toUpperCase().padStart(2, '0')}>`)!) };
    }
    const ids: number[] = [];
    for (let i = 0; i < whole.length; i = next[i].to) ids.push(...next[i].ids);
    return ids;
  }

  private near(letter: string): string {
    const [bare] = letter.normalize('NFD');
    return this.known.has(bare) ? bare : letter;
  }
}
