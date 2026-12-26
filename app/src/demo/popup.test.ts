import { beforeEach, expect, it, vi } from 'vitest';
import { Library } from '../data/library';
import type { Snapshot } from '../data/types';
import type { Prompts } from './librarian';
import { scenesOf } from './popup';

const library = new Library({
  format: 1, revision: 1, generated: '', library: { id: 'l', name: '' }, me: 'me', people: [], rooms: [], units: [], items: [], states: [], series: [], wishlist: [],
  authors: [{ id: 'a', name: 'Richard Osman' }], works: [{ id: 'w', title: 'The Thursday Murder Club', authors: ['a'], about: 'Four friends meet.' }], copies: [{ id: 'c', work: 'w', status: 'on_shelf' }],
} as unknown as Snapshot);
const prompts = { popup: 'Tell {title}. Known: {about}.', popupLookUp: 'Look up {title}, by {author}.' } as unknown as Prompts;
const scene = (place: string) => ({ place, time: 'day', things: [{ what: 'teapot', at: 'left' }], people: [{ what: 'old woman', at: 'right', does: 'talking' }], say: 'Four friends in a retirement village meet every Thursday, and go through old murders that the police never solved.' });
const story = JSON.stringify({ openings: [scene('parlour'), scene('garden'), scene('churchyard'), scene('kitchen')].slice(0, 3) });

let asked: { words: string; web: boolean }[];
function claudeSays(notes: string | Error, web = true) {
  asked = [];
  const answer = async (words: string, options?: { webSearch?: boolean }) => {
    asked.push({ words, web: Boolean(options?.webSearch) });
    if (!options?.webSearch) return { text: story };
    if (notes instanceof Error) throw notes;
    return { text: notes };
  };
  const sample = Object.assign(answer, { json: answer, limits: async () => ({ ...(web && { webSearch: {} }) }) });
  vi.stubGlobal('window', { claude: { use: async (what: string) => (what === 'sample' ? sample : null) } });
}
beforeEach(() => vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 })));

it('looks a book up before it tells it', async () => {
  claudeSays('Joyce used to be a nurse.');
  expect((await scenesOf('w', library, prompts)).openings.length).toBeGreaterThan(1);
  expect(asked).toEqual([
    { words: 'Look up The Thursday Murder Club, by Richard Osman.', web: true },
    { words: 'Tell The Thursday Murder Club. Known: Four friends meet.\n\nJoyce used to be a nurse..', web: false },
  ]);
});

it('tells it all the same when nobody can search, nothing is found or the search goes wrong', async () => {
  for (const [notes, web, times] of [['', false, 1], ['Nothing.', true, 2], [Object.assign(new Error('no'), { code: 'rate_limited' }), true, 2]] as const) {
    claudeSays(notes, web);
    expect((await scenesOf('w', library, prompts)).openings.length).toBeGreaterThan(1);
    expect(asked).toHaveLength(times);
    expect(asked.at(-1)).toEqual({ words: 'Tell The Thursday Murder Club. Known: Four friends meet..', web: false });
  }
});
