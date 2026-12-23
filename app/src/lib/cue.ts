/**
 * Who answers whom in the next round of the book club, and how. Left to itself a model lets everybody
 * speak in turn to the person who asked, so it is decided here, from who is there, what was asked and
 * what happened in the last rounds. The cue goes along with the question: "atticus,vimes:flat:atticus"
 * is Atticus who answers and Vimes who tells him that he is wrong; ":short" behind it is in a few words.
 * What the words stand for is in the librarians' own texts (backend ai/regards.py).
 */
import { PERSONAS, personaOf, type Persona } from './persona';
import type { Exchange } from './talk';

/** What a reply does: agree, disagree, or a bit of both. "Past" is somebody who says something else about the book. The keys are those of `MOVES` in ai/regards.py. */
const LEANS: Record<string, { for?: true; against?: true }> = {
  backs: { for: true },
  further: { for: true },
  grudging: { for: true },
  yields: { for: true },
  half: { for: true, against: true },
  asker: { against: true },
  earlier: { against: true },
  flat: { against: true },
  scene: { against: true },
  holds: { against: true },
  sides: { against: true },
  past: {},
};

/** How a round can go. A answers the question; "B:flat:A" is somebody who then answers A. */
const ROUNDS = [
  'B:backs:A',
  'B:further:A',
  'B:grudging:A',
  'B:half:A',
  'B:flat:A',
  'B:scene:A',
  'B:asker:A',
  'B:earlier:A',
  'B:flat:A,A:holds:B',
  'B:scene:A,A:yields:B',
  'B:half:A,A:holds:B',
  'B:asker:A,A:yields:B',
  'B:past:A',
  'B:flat:A,C:past:A',
  'B:further:A,C:past:A',
  'B:flat:A,C:sides:B',
  'B:scene:A,C:sides:B',
  'B:backs:A,C:flat:B',
  'B:further:A,C:half:B',
  'B:grudging:A,C:asker:A',
  'B:half:A,C:further:B',
].map((round) => round.split(',').map((part) => part.split(':')));

/** Words in their names that are ordinary words as well. */
const COMMON = new Set(['the', 'librarian', 'march', 'sharp', 'precious', 'mma']);
const NAMES = PERSONAS.flatMap((p) => [...new Set(`${p.called} ${p.name}`.toLowerCase().split(' '))].filter((w) => !COMMON.has(w)).map((word) => ({ word, key: p.key })));

/** The same word, or one letter wrong in a long one: people type "Hurcule". */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let n = 0;
  while (a[n] === b[n]) n++;
  return a.slice(n + (a.length >= b.length ? 1 : 0)) === b.slice(n + (b.length >= a.length ? 1 : 0));
}

const WORD = /(?<!@)(?:\b(my|our|his|her|their|your|a|the|jou|ons|sy|haar|die|'n)\s+)?(?:\b(?:mr|mrs|miss|mister|mistress|madame|monsieur|commander|mma|rra)\.?\s+)?(?<!\p{L})(\p{L}+)/gu;

/** The question with "@vimes" for each of them. Two are called Sam: then it's the one who is there. "My granny" is somebody else. */
function marked(text: string, room: Persona[]): string {
  const whole = PERSONAS.filter((p) => p.name.includes(' ') && (p.key !== 'plain' || room.includes(p)))
    .reduce((words, { name, key }) => words.replace(new RegExp(`\\b${name}\\b`, 'gi'), `@${key}`), text.replaceAll('@', '').replaceAll('’', "'"))
    .toLowerCase();
  return whole
    .replace(WORD, (words, whose, word) => {
      const those = NAMES.filter((n) => near(word, n.word));
      const one = those.find((n) => room.some((p) => p.key === n.key)) ?? those.at(0);
      return one && !whose ? `@${one.key}` : words;
    })
    .replace(/(@\w+) \1\b/g, '$1');
}

const RIGHT = 'right|wrong|serious|sure|reg|verkeerd';
const SOME = String.raw`@\w+(?:(?:,|,? (?:and|en|&)) @\w+)*`;
const either = (...forms: string[]) => new RegExp(forms.join('|'), 'g');
/** "Granny, …" and "…, Granny?" */
const CALLED = either(String.raw`^\W*(?:${SOME})\s*[,.:;?!-]`, String.raw`[,.?!]\s*(?:${SOME})\W*$`);
const PAIR = either(String.raw`@\w+ (?:or|of|vs\.?|versus) @\w+`);
const ABOUT = either(String.raw`\b(?:of|about|van|oor|with|met) (?:${SOME})`, String.raw`\b(?:is|was|are|were) (?:${SOME}) (?:\w+ )?(?:${RIGHT})\b`);
const GROUP = either(SOME);

const keysIn = (text: string, form = GROUP) => [...text.matchAll(form)].flatMap(([part]) => [...part.matchAll(/@(\w+)/g)].map(([, key]) => key));
const without = (all: string[], ...some: (string | undefined)[]) => all.filter((key) => !some.includes(key));

/** Which of them are spoken to, and which are only talked about. */
function named(words: string) {
  const all = [...new Set(keysIn(words))];
  const pair = keysIn(words, PAIR);
  const called = without(keysIn(words, CALLED), ...pair);
  const others = without(all, ...pair, ...keysIn(words, ABOUT));
  const group = [...words.matchAll(GROUP)].map(([part]) => keysIn(part)).find((keys) => keys.includes(others[0])) ?? [];
  const to = called.length ? called : group.filter((key) => others.includes(key));
  return { to, about: without(all, ...to) };
}

/** They stir it up: "is he right?", "Granny, is Vimes right?", "what do the others think?" */
const OIL = either(
  String.raw`\b(?:is|are|was|were) (?:you|he|she|they|that|hy|sy|jy|julle|hulle|dit|@\w+) (?:\w+ )?(?:${RIGHT})\b`,
  String.raw`\bwho(?:'s| is| of you is) right\b|\bwie is reg\b`,
  String.raw`\b(?:do|does|don't|doesn't|would) (?:you|he|she|they|the|everybody|anybody|anyone|@\w+)(?: \w+){0,2} (?:dis)?agree\b`,
  String.raw`^\W*(?:(?:no|yes|but|and|well|so),? )?(?:(?:i|who|everybody|everyone|anybody|anyone) )?(?:[\w']+ )?(?:dis)?agrees?\b`,
  String.raw`\bstem\b.*\bsaam\b|\bsaamstem|\b(?:jy|julle|almal) (?:\w+ )?eens\b`,
  String.raw`^\W*(?:\w+ )?argue\b|\bdo the (?:others|rest)\b|\bdink die (?:ander|res)\b|\b(?:every|any)(?:body|one) else\W*$`,
);
/** "He" is somebody of their own. */
const THEIRS = /\b(?:my|our|ons) \w+.*\b(?:he|she|they|hy|sy|hulle)\b/;
const VOTE = /^\W*(?:vote|stem|who votes|wie stem)\b(?!.*\bsaam\b)|\b(?:let'?s|let us|laat ons|kom ons|please|all|you|julle)(?: moet)? (?:vote|stem)\b(?!.*\bsaam\b)|\b(?:take|have|call|want) a vote\b|\bto (?:a|the) vote\b|\bhands up\b|\bshow of hands\b/;
/** Everybody else there: "what do you think of the rest of the book club?" */
const COMPANY = /\b(?:of|about|van|oor) (?:(?:the|die|your|jou) )?(?:(?:others?|ander)(?: in the club\b|(?! (?:in|of|by|from|book|books|boek|boeke)\b))|rest of (?:you|them|the (?:book ?)?club)|res van die (?:boek)?klub|each other|one another|mekaar|colleagues|(?:other )?librarians|(?:book ?)?club|boekklub)\b|\bwho do you (?:\w+ )?(?:like|trust|admire|get on)\b/;
const THEM = /\b(?:he|she|him|her|them|they|hy|sy|hom|haar|hulle)\b/;

const FEW = 4; // of the others, when somebody alone is asked about all of them
const hash = (text: string) => [...text].reduce((sum, c) => (Math.imul(sum, 31) + c.codePointAt(0)!) >>> 0, 7);
const knows = (who: string, all: string[]) => all.map((to) => `${who}:knows:${to}`);
/** The parts of a cue in which somebody agrees or disagrees with somebody. */
const replies = (cue = '') => cue.split(',').map((part) => part.split(':')).filter(([, how]) => how in LEANS);

/** One of them alone knows the others, and only needs to be told about them when they come up. */
function alone(text: string, [me]: Persona[], before?: Exchange): string[] {
  const about = without(keysIn(text), me.key);
  if (about.length) return [...new Set(about)];
  if (COMPANY.test(text)) return without(PERSONAS.map((p) => p.key), me.key, 'plain').sort((a, b) => hash(text + a) - hash(text + b)).slice(0, FEW);
  return THEM.test(text) ? (before?.cue?.split(',').flatMap((part) => part.split(':knows:')[1] ?? []) ?? []) : [];
}

/** `topic`: what they have in front of them. Empty when there is nothing to arrange. */
export function cueFor(question: string, room: Persona[], past: Exchange[], topic = ''): string {
  const before = past.at(-1);
  const text = marked(question, room);
  if (room.length < 2) return knows(room[0].key, alone(text, room, before)).join(',');
  const keys = room.map((p) => p.key);
  if (VOTE.test(text)) return keys.map((key) => `${key}:votes`).join(',');

  // Whoever has said least comes first; the question itself decides between equals.
  const rounds = past.filter((e) => e.said.length > 1).slice(-3);
  const seed = hash(`${text}${past.length}`);
  const spoke = (key: string) => rounds.reduce((n, e) => n + e.said.filter((s) => s.who === key).length, 0);
  const least = (from: string[], more: (key: string) => number = () => 0) =>
    [...from].sort((a, b) => more(a) + spoke(a) - more(b) - spoke(b) || hash(`${seed}${a}`) - hash(`${seed}${b}`));
  const minds = without(keys, 'plain'); // it has no opinions

  const names = named(text);
  const spokenTo = names.to.filter((key) => keys.includes(key));
  const asked = COMPANY.test(text) ? without(keys, spokenTo[0]) : [...names.about, ...without(names.to, ...keys)];

  if (before?.said.length && text.match(OIL) && !THEIRS.test(text)) {
    // One of them judges what another said, and hears back about it.
    const judge = spokenTo[0] ?? least(without(minds, ...asked), (key) => (before.said.some((s) => s.who === key) ? 9 : 0))[0];
    const others = before.said.map((s) => s.who).filter((key) => key !== judge && keys.includes(key));
    const meant = /\b(?:she|sy)\b/.test(text) ? 'she' : /\b(?:he|hy)\b/.test(text) ? 'he' : /\b(?:they|hulle)\b/.test(text) ? 'they' : undefined;
    const judged = asked.find((key) => key !== judge && keys.includes(key)) ?? others.findLast((key) => personaOf(key).is === meant) ?? others.at(-1);
    if (judge && judged) return `${judge}:rules:${judged},${judged}:ruled:${judge}`;
  }

  const opened = (key: string) => 2 * rounds.filter((e) => e.said[0].who === key).length;
  const own = room.find((p) => p.own?.test(`${question}\n${topic}`) || p.tongue?.test(question))?.key;
  const others = without(minds.length > 1 ? minds : keys, ...(COMPANY.test(text) ? [] : asked));
  const a = spokenTo[0] ?? (asked.length ? undefined : own) ?? least(others.length ? others : minds, opened)[0];
  const about = knows(a, without(asked, a));
  const hurt = least(without(asked, a, 'plain').filter((key) => keys.includes(key)))[0];
  if (hurt) return [...about, `${hurt}:stung:${a}`].join(',');

  const answered = (key: string) =>
    3 * rounds.slice(-2).filter((e) => replies(e.cue).some(([who, , to]) => (who === key && to === a) || (who === a && to === key))).length;
  const [b, c] = [...spokenTo.slice(1), ...least(without(minds, ...spokenTo, a), answered)];
  if (!b) return `${a},${without(keys, a)[0]}:facts:${a}`;

  // Never the same twice running, and after two rounds that all went one way it goes the other.
  const lately = rounds.slice(-2).map((e) => replies(e.cue).map(([, how]) => how));
  const lacks = (lean: 'for' | 'against') => lately.length > 1 && !lately.flat().some((how) => LEANS[how][lean]);
  const fit = ROUNDS.filter(
    (parts) =>
      (c || !parts.some(([who]) => who === 'C')) &&
      (a !== 'plain' || !parts.some(([who]) => who === 'A')) &&
      !parts.some(([, how]) => lately.at(-1)?.includes(how) || (how === 'earlier' && !spoke(a))) &&
      (['for', 'against'] as const).every((lean) => !lacks(lean) || parts.some(([, how]) => LEANS[how][lean])),
  );
  const who: Record<string, string> = { A: a, B: b, C: c };
  // People don't all talk at the same length.
  const size = (key: string) => (hash(`${seed}${key}`) % 3 ? '' : ':short');
  return [a, ...about, ...fit[seed % fit.length].map(([from, how, to]) => `${who[from]}:${how}:${who[to]}${size(from)}`)].join(',');
}
