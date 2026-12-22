/** What several librarians say, taken apart: "Vimes: No.\nGandalf: Not yet." is two turns. */
import { PERSONAS, type Persona } from './persona';

export interface Turn {
  who: string;
  text: string;
}

const names = new Map(PERSONAS.flatMap((p) => [p.called, p.name].map((name) => [name.toLowerCase(), p.key] as const)));
const longestFirst = [...names.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const TAG = new RegExp(`(?:^|\\n)[ \\t]*[*_]*(${longestFirst.join('|')})[*_]*[ \\t]*:[*_]*[ \\t]*`, 'gi');

/** The text up to a last line that may still turn out to be somebody's name. */
function settled(text: string): string {
  const start = text.lastIndexOf('\n') + 1;
  const line = text.slice(start).replace(/^[\s*_]+/, '').replace(/[\s*_]+$/, '').toLowerCase();
  return [...names.keys()].some((name) => name.startsWith(line)) ? text.slice(0, start) : text;
}

/** `more`: the text is still being written. */
export function turnsOf(text: string, room: Persona[], more = false): Turn[] {
  if (room.length < 2) return text.trim() ? [{ who: room[0].key, text: text.trim() }] : [];
  const said = more ? settled(text) : text;
  const turns: Turn[] = [];
  const add = (who: string, words: string) => {
    const clean = words.trim();
    const last = turns.at(-1);
    if (last?.who === who) last.text = [last.text, clean].filter(Boolean).join('\n\n');
    else if (clean || who) turns.push({ who, text: clean });
  };
  let who = '';
  let from = 0;
  for (const tag of said.matchAll(TAG)) {
    const before = said.slice(from, tag.index);
    if (who || before.trim()) add(who || room[0].key, before);
    who = names.get(tag[1].toLowerCase())!;
    from = tag.index + tag[0].length;
  }
  const rest = said.slice(from);
  if (who || rest.trim()) add(who || room[0].key, rest);
  return more ? turns : turns.filter((t) => t.text);
}
