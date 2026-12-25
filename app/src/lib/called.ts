/** Which of the librarians a question is meant for. Everything else about a round of the book club they decide themselves (club.ts). */
import { PERSONAS, type Persona } from './persona';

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

const SOME = String.raw`@\w+(?:(?:,|,? (?:and|en|&)) @\w+)*`;
const either = (...forms: string[]) => new RegExp(forms.join('|'), 'g');
/** "Granny, …" and "…, Granny?" */
const CALLED = either(String.raw`^\W*(?:${SOME})\s*[,.:;?!-]`, String.raw`[,.?!]\s*(?:${SOME})\W*$`);
/** "Granny or Vimes" and "what do you think of Granny?" are about them. */
const ABOUT = either(String.raw`@\w+ (?:or|of|vs\.?|versus) @\w+`, String.raw`\b(?:of|about|van|oor|with|met) (?:${SOME})`, String.raw`\b(?:is|was|are|were) (?:${SOME}) (?:\w+ )?(?:right|wrong|serious|sure|reg|verkeerd)\b`);

/** "Sshh Gandalf", "be quiet, Granny", "not you, Vimes": they are told to leave the word to somebody else. */
const HUSH = String.raw`(?:s+h+|sh?ush|hush|(?:be|keep) quiet|shut up|zip it|not you|bly stil|sjuut|nie jy nie)`;
/** These are in titles and descriptions too ("Granny, silence of the lambs?"), so they have to stand by themselves. */
const STILL = String.raw`(?:quiet|silence|stil)`;
const THOSE = String.raw`@\w+(?:,? (?:and|en|&) @\w+)*`;
const HUSHED = either(
  String.raw`(?:\b${HUSH}|(?:^|[.,!?;]\s*)${STILL})\b\W*(?:(?:now|please|nou|asseblief)\b\W*)?${THOSE}`,
  String.raw`${THOSE}\W*(?:(?:now|please|nou|asseblief)\b\W*)?(?:${HUSH}\b|${STILL}(?=\s*(?:$|[.,!?;]|(?:now|please|nou|asseblief)\b)))`,
);

const keysIn = (text: string, form: RegExp) => [...text.matchAll(form)].flatMap(([part]) => [...part.matchAll(/@(\w+)/g)].map(([, key]) => key));

/** Who are told to be quiet, while there is more in the question than that. */
export function hushedIn(question: string, room: Persona[]): string[] {
  const all = marked(question, room);
  return /\p{L}/u.test(all.replace(HUSHED, ' ')) ? keysIn(all, HUSHED) : [];
}

/** Who are spoken to, and who are only talked about, or told to be quiet while somebody else is asked something. */
export function calledIn(question: string, room: Persona[]): { to: string[]; about: string[] } {
  const all = marked(question, room);
  const rest = all.replace(HUSHED, ' ');
  const words = /\p{L}/u.test(rest) ? rest : all;
  const here = (keys: string[]) => [...new Set(keys)].filter((key) => room.some((p) => p.key === key));
  const everyone = here(keysIn(all, /@\w+/g));
  const named = here(keysIn(words, /@\w+/g));
  const [called, about] = [here(keysIn(words, CALLED)), here(keysIn(words, ABOUT))];
  const to = called.length ? called : named.filter((key) => !about.includes(key));
  return { to, about: everyone.filter((key) => !to.includes(key)) };
}

const VOTE = /^\W*(?:vote|stem|who votes|wie stem)\b(?!.*\bsaam\b)|\b(?:let'?s|let us|laat ons|kom ons|please|all|you|julle)(?: moet)? (?:vote|stem)\b(?!.*\bsaam\b)|\b(?:take|have|call|want) a vote\b|\bto (?:a|the) vote\b|\bhands up\b|\bshow of hands\b/i;
export const isVote = (question: string) => VOTE.test(question.replaceAll('’', "'"));

const WHO_OF_YOU = /\b(?:who|which|any|one|anyone|anybody) (?:one )?(?:of|among) you\b|\bhave you ever\b|\bha(?:ve|s) (?:any|one) of you\b|\bhas any(?:one|body)\b|\bwie van julle\b|\bhet (?:jy|julle) al\b/i;
/** "Who of you has been in a submarine?" asks for somebody's own life, and not for a book. */
export const asksTheirLife = (question: string) => WHO_OF_YOU.test(question) && !/\b(?:books?|read|story|stories|novels?|boeke?|gelees)\b/i.test(question);

const EVERYBODY = /\b(?:you all|all of you|each of you|everybody|everyone|you lot|(?:the )?rest of you|the others|julle almal|almal van julle)\b(?!.*\bvote)/i;
/** "What do you all think?" */
export const isForAll = (question: string) => EVERYBODY.test(question);
