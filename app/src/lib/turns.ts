/** What several librarians say, taken apart: "Vimes: No.\nGandalf to Vimes: Not yet." is two turns, and the second one is meant for Vimes. */
import { PERSONAS, personaOf, type Persona } from './persona';

export interface Turn {
  who: string;
  /** Whom of the others it is an answer to. */
  to?: string;
  text: string;
}

// First and last names too; where two people have the same, it is the one who is called that.
const names = new Map(
  [...PERSONAS.flatMap((p) => [p.name.split(' ')[0], p.name.split(' ').at(-1)!].map((name) => [name, p.key])), ...PERSONAS.flatMap((p) => [p.called, p.name].map((name) => [name, p.key]))].map(([name, key]) => [name.toLowerCase(), key] as const),
);
const longestFirst = [...names.keys()].sort((a, b) => b.length - a.length);
const NAME = `[*_]*(${longestFirst.join('|')})[*_]*`;
const TAG = new RegExp(`(?:^|\\n)[ \\t]*${NAME}(?:,?[ \\t]+\\(?(?:to|aan|vir)[ \\t]+([^:\\n]{1,40}))?[ \\t]*:[*_]*[ \\t]*`, 'gi');
/** The start of what may become "Gandalf to Mister Vimes:". */
const OPENING = new RegExp(`^(${longestFirst.join('|')}),?( \\(?(t|a|aa|v|vi|(to|aan|vir)( .{0,40})?)?)?$`, 'i');
const ANYBODY = new RegExp(`\\b(${longestFirst.join('|')})\\b`, 'i');
const known = (name = '') => names.get(ANYBODY.exec(name)?.[1].toLowerCase() ?? '');

/** The text up to a last line that may still turn out to be somebody's name. */
function settled(text: string): string {
  const start = text.lastIndexOf('\n') + 1;
  const line = text.slice(start).replace(/^[\s*_]+/, '').replace(/[*_]/g, '').toLowerCase();
  return OPENING.test(line) || longestFirst.some((name) => name.startsWith(line.trimEnd())) ? text.slice(0, start) : text;
}

/** The other way round, as it was written. */
export const inOne = (turns: Turn[]) => turns.map(({ who, to, text }) => `${personaOf(who).called}${to ? ` to ${personaOf(to).called}` : ''}: ${text}`).join('\n');

/** `more`: the text is still being written. */
export function turnsOf(text: string, room: Persona[], more = false): Turn[] {
  const said = more ? settled(text) : text;
  if (room.length < 2) {
    // After a talk in a room, somebody on their own may still begin with their name.
    const [tag] = said.trimStart().matchAll(TAG);
    const theirs = tag?.index === 0 && names.get(tag[1].toLowerCase()) === room[0].key;
    const words = said.trimStart().slice(theirs ? tag[0].length : 0).trim();
    return words ? [{ who: room[0].key, text: words }] : [];
  }
  const turns: Turn[] = [];
  const add = (who: string, words: string, to?: string) => {
    const clean = words.trim();
    const last = turns.at(-1);
    if (last?.who === who) last.text = [last.text, clean].filter(Boolean).join('\n\n');
    else if (clean || who) turns.push({ who, ...(to && to !== who && { to }), text: clean });
  };
  let who = '';
  let to: string | undefined;
  let from = 0;
  for (const tag of said.matchAll(TAG)) {
    const before = said.slice(from, tag.index);
    if (who || before.trim()) add(who || room[0].key, before, to);
    who = names.get(tag[1].toLowerCase())!;
    to = known(tag[2]);
    from = tag.index + tag[0].length;
  }
  const rest = said.slice(from);
  if (who || rest.trim()) add(who || room[0].key, rest, to);
  return more ? turns : turns.filter((t) => t.text);
}
