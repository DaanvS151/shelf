/** What the checker wrote about a spine, in the words of somebody who stands in front of it. */
import { capital } from './text';

/** What was read, between quotes or in capitals. A title may have a quote of its own: 'THE HOLY QUR'AN'. */
const SAYS = /^(?:The )?([Ss]pine|[Cc]over)\b[\w ]*? (?:reads|says) (?:(["'‘“])(.+?)(?<=\S)["'’”](?=[\s,;.]|$)|([^a-z,;]*[^a-z,;\s])(?=[\s,;.]|$))/;
const OFFICE = /\b(databases?|records?|catalogues?|r\d+|committed|candidates?|title-only|pairing|metadata)\b/i;

export function plainly(why: string, guess?: string): string | undefined {
  const [, side, , quoted, capitals] = SAYS.exec(why.trim()) ?? [];
  const words = (quoted ?? capitals)?.replace(/\s*[|•]\s*/g, ' · ');
  if (words) return `The ${side.toLowerCase()} says “${words}”${guess ? `, so it is probably ${guess}` : ''}.`;
  // In other words: without the parts that only mean something to whoever keeps the books.
  const rest = why.split(/(?<=[;,.])\s+/).filter((part) => !OFFICE.test(part)).join(' ').replace(/[;,.\s]+$/, '');
  return rest ? `${capital(rest)}.` : undefined;
}
