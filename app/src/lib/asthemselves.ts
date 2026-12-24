/** "Vimes likes that", said by Vimes: a model that plays somebody sometimes talks about them instead. That isn't shown. */
import type { LibrarianEvent } from '../api';
import type { Persona } from './persona';

const VERB = '(?:\\w+s|had|did|would|could|can|will|never|always)\\b';
export const asAnother = (text: string, { called }: Persona) => new RegExp(`(?:^|[.!?,]["”’]?\\s+|\\b(?:and|but|so|because) )${called} (?!is my name)${VERB}`).test(text);

/** Splits before the white space after a sentence: that belongs to the next one. */
const SENTENCES = /(?<=[.!?]["”’)]?)(?=\s)/;

/**
 * An answer without the sentences in which somebody speaks of themselves by name. Only a sentence that begins with
 * that name waits until it is whole; the rest goes on at once. An answer that is nothing else stays as it is.
 */
export async function* asThemselves(events: AsyncIterable<LibrarianEvent>, who: Persona): AsyncGenerator<LibrarianEvent> {
  let said = '';
  let line = ''; // the sentence that is under way
  let held: LibrarianEvent[] | undefined;
  const waits = () => {
    const words = line.trimStart();
    return words.startsWith(who.called) || who.called.startsWith(words);
  };
  function* letGo(): Generator<LibrarianEvent> {
    const events = held ?? [];
    held = undefined;
    const drop = said.trim() && asAnother(line.trim(), who);
    for (const event of events) {
      if (!('text' in event)) yield event;
      else if (!drop) {
        said += event.text;
        yield event;
      }
    }
  }
  for await (const event of events) {
    if (!('text' in event)) {
      if (held && !('done' in event || 'error' in event)) held.push(event);
      else {
        yield* letGo();
        yield event;
      }
      continue;
    }
    if (/[.!?]["”’)]?$/.test(line) && /^\s/.test(event.text)) {
      yield* letGo();
      line = '';
    }
    const parts = event.text.split(SENTENCES);
    for (const [n, part] of parts.entries()) {
      line += part;
      if (waits()) (held ??= []).push({ text: part });
      else {
        yield* letGo();
        said += part;
        yield { text: part };
      }
      if (n < parts.length - 1) {
        yield* letGo();
        line = '';
      }
    }
  }
  yield* letGo();
}
