/**
 * The librarians by way of OpenRouter, with the model they also use at home.
 *
 * A page on claude.ai can't call another site and must never hold a key. It may use the reader's own
 * connectors, and OpenRouter has one: claude.ai signs in there and pays from their account. That
 * connector takes one instruction and one message, answers in one piece and has no eyes.
 */
import { use, type Turn } from './claude';

export const CONNECTOR = 'OpenRouter'; // what it has to be called on claude.ai
export const PLACE = 'https://claude.ai/customize/connectors';
export const ADDRESS = 'https://mcp.openrouter.ai/mcp';
const MODEL = 'meta/muse-ember-1.1'; // the only model it may ever ask for

interface Server {
  server: string;
  authStatus?: string;
}

interface Connectors {
  callTool: (server: string, tool: string, input: unknown, options?: { signal?: AbortSignal; cache?: false }) => Promise<{ content?: { type: string; text?: string }[] }>;
  listTools: () => Promise<{ servers: Server[] }>;
}

/** Ready to use, signed out (it lapses after a week), or not there at all. */
export type Link = 'ready' | 'lapsed' | 'none';

export async function link(): Promise<Link> {
  const connectors = await use<Connectors>('mcp');
  const servers = await connectors?.listTools?.().then((list) => list.servers, () => undefined);
  const ours = servers?.find((s) => s.server === CONNECTOR);
  if (!ours) return 'none';
  return ours.authStatus === 'needs_reauth' ? 'lapsed' : 'ready';
}

export const LAPSED = `OpenRouter wants you to sign in again, as it does every week. On claude.ai: Customize, Connectors, ${CONNECTOR}, Connect.`;

export const HOW = `The librarians can also answer through OpenRouter. On claude.ai: Customize, Connectors, add a custom connector called ${CONNECTOR} with the address ${ADDRESS}, and connect it.`;

const SAID: Record<string, string> = {
  needs_reauth: LAPSED,
  tool_error: 'OpenRouter couldn’t answer. Your credit there may have run out.',
};

/** Why OpenRouter didn't answer. */
export class NoAnswer extends Error {
  constructor(readonly code = '') {
    super(SAID[code] ?? 'OpenRouter didn’t answer. Try again in a moment.');
  }
}

/** The talk so far and what they say now, as one message. */
export function told(turns: Turn[]): string {
  const now = turns.at(-1)!.content;
  const before = turns.slice(0, -1);
  if (!before.length) return now;
  const past = before.map((t) => `${t.role === 'user' ? 'THEM' : 'YOU'}: ${t.content}`).join('\n\n');
  return `What was said so far:\n\n${past}\n\nNow they say:\n\n${now}\n\nAnswer that, without a name or label in front unless your briefing asks for one.`;
}

/** The connector adds a line about the model and the bill to every answer. */
export const bare = (text: string) => text.replace(/\s*\(model: [^\n]*\)\s*$/, '').trim();

/** Asks it. The first time on a page claude.ai asks the reader whether that is all right. */
export async function send(briefing: string, turns: Turn[], signal?: AbortSignal): Promise<string> {
  const connectors = await use<Connectors>('mcp');
  if (!connectors) throw new NoAnswer();
  try {
    const { content } = await connectors.callTool(
      CONNECTOR,
      'send-message',
      { model: MODEL, system: briefing, message: told(turns), reasoning_effort: 'low', max_tokens: 6000, timeout_ms: 60_000 },
      { cache: false, signal },
    );
    const text = bare((content ?? []).flatMap((block) => (block.type === 'text' && block.text) || []).join('\n'));
    if (!text) throw new NoAnswer();
    return text;
  } catch (error) {
    const { code } = error as { code?: string };
    if (code === 'cancelled' || error instanceof NoAnswer) throw error;
    throw new NoAnswer(code);
  }
}
