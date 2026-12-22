import { afterEach, describe, expect, it, vi } from 'vitest';
import { bare, CONNECTOR, link, NoAnswer, send, told } from './openrouter';

const around = (mcp: unknown) => vi.stubGlobal('window', { claude: { use: async (name: string) => (name === 'mcp' ? mcp : null) } });
afterEach(() => vi.unstubAllGlobals());

const reply = (text: string) => ({ content: [{ type: 'text', text }] });
const FOOT = '\n\n(model: meta/muse-ember-1.1, generation id: gen-1-abc, input tokens: 1479, output tokens: 557, reasoning tokens: 519)';

describe('the OpenRouter connector', () => {
  it('is there, signed out, or not there', async () => {
    const listing = (servers: unknown[]) => around({ listTools: async () => ({ servers }) });
    listing([{ server: CONNECTOR, authStatus: 'unknown' }]);
    expect(await link()).toBe('ready');
    listing([{ server: CONNECTOR, authStatus: 'needs_reauth' }]);
    expect(await link()).toBe('lapsed');
    listing([{ server: 'Something else', authStatus: 'connected' }]);
    expect(await link()).toBe('none');
    around(null);
    expect(await link()).toBe('none');
    around({ listTools: async () => Promise.reject({ code: 'not_granted' }) });
    expect(await link()).toBe('none');
  });

  it('is only ever asked for the one model, and never remembered', async () => {
    const callTool = vi.fn(async (..._: unknown[]) => reply(`Dune [b1].${FOOT}`));
    around({ callTool });
    expect(await send('You are Nell.', [{ role: 'user', content: 'Something big?' }])).toBe('Dune [b1].');
    const [server, tool, input, options] = callTool.mock.calls[0];
    expect([server, tool]).toEqual(['OpenRouter', 'send-message']);
    expect(input).toMatchObject({ model: 'meta/muse-ember-1.1', system: 'You are Nell.', message: 'Something big?' });
    expect(options).toMatchObject({ cache: false });
  });

  it('hears what was said before', () => {
    const message = told([{ role: 'user', content: 'Something big?' }, { role: 'assistant', content: 'Dune [b1].' }, { role: 'user', content: 'Where is it?' }]);
    expect(message).toMatch(/THEM: Something big\?\n\nYOU: Dune \[b1\]\.\n\nNow they say:\n\nWhere is it\?/);
  });

  it('loses the line about the bill, but not a remark in brackets', () => {
    expect(bare(`Read it (twice).${FOOT}`)).toBe('Read it (twice).');
    expect(bare('Read it.\n(It is long.)')).toBe('Read it.\n(It is long.)');
  });

  it('says what the matter is', async () => {
    const failing = (code: string) => around({ callTool: async () => Promise.reject({ code, message: '' }) });
    failing('needs_reauth');
    await expect(send('', [{ role: 'user', content: 'Hi' }])).rejects.toThrow(/sign in again/);
    failing('tool_error');
    await expect(send('', [{ role: 'user', content: 'Hi' }])).rejects.toThrow(/credit/);
    failing('cancelled');
    await expect(send('', [{ role: 'user', content: 'Hi' }])).rejects.toMatchObject({ code: 'cancelled' });
    around({ callTool: async () => reply(FOOT) });
    await expect(send('', [{ role: 'user', content: 'Hi' }])).rejects.toBeInstanceOf(NoAnswer);
  });
});
