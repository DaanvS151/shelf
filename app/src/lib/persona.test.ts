import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Persona } from './persona';

beforeEach(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
});

/** The app after it was closed and opened again. */
async function open() {
  vi.resetModules();
  return import('./persona');
}
const called = (room: Persona[]) => room.map((p) => p.called);

describe('who looks after the books', () => {
  it('is the book club until somebody is chosen, also the next time', async () => {
    const { persona } = await open();
    expect(called(persona.room)).toEqual(called(persona.club));
    expect(persona.alone.called).toBe('Nell');
    persona.choose('hester');
    expect((await open()).persona.current.called).toBe('Hester');
  });

  it('is whoever wrote a slip while they talk about it, and not the day after', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-22T20:00') });
    (await open()).persona.choose('hester');
    (await open()).persona.visit('granny', 'nell', 'granny');
    expect(called((await open()).persona.room)).toEqual(['Granny', 'Nell']);
    vi.setSystemTime(new Date('2026-12-23T08:00'));
    expect(called((await open()).persona.room)).toEqual(['Hester']);
    vi.useRealTimers();
  });

  it('begins with the club, and still knows who was chosen before that', async () => {
    localStorage.setItem('librarian', 'hester');
    localStorage.setItem('alone', 'jo');
    const { persona } = await open();
    expect(persona.room.length).toBeGreaterThan(1);
    expect(persona.alone.called).toBe('Hester');
    persona.choose('vimes', 'granny');
    expect(persona.alone.called).toBe('Hester');
  });

  it('is the book club again when the one that was chosen no longer works here', async () => {
    (await open()).persona.choose('somebody who left');
    const { persona } = await open();
    expect(called(persona.room)).toEqual(called(persona.club));
  });

  it('can be a book club, in the order they were asked', async () => {
    (await open()).persona.choose('vimes', 'granny', 'poirot');
    const { persona } = await open();
    expect(called(persona.room)).toEqual(['Vimes', 'Granny', 'Poirot']);
    expect(persona.current.called).toBe('Vimes');
  });

  it('is nobody twice, and no more than fit round the table', async () => {
    const { persona, PERSONAS } = await open();
    persona.choose('vimes', 'somebody who left', 'granny', 'vimes');
    expect(called(persona.room)).toEqual(['Vimes', 'Granny']);
    persona.choose(...PERSONAS.map((p) => p.key));
    expect(persona.room).toHaveLength(6);
  });

  it('is the same one as before when the club goes home', async () => {
    const { persona } = await open();
    persona.choose('nell');
    persona.choose(...persona.club.map((p) => p.key));
    persona.choose('gandalf', 'granny');
    expect((await open()).persona.alone.called).toBe('Nell');
  });

  it('can be one of them for a while, without breaking up the book club', async () => {
    const { persona } = await open();
    expect(persona.club.length).toBeGreaterThan(1); // there is one to begin with
    persona.choose('vimes', 'granny');
    persona.choose('nell');
    const later = await open();
    expect(called(later.persona.room)).toEqual(['Nell']);
    expect(called(later.persona.club)).toEqual(['Vimes', 'Granny']);
  });

  it('is named as people would in a sentence', async () => {
    const { nameOf, personaOf } = await open();
    expect([['nell'], ['plain'], ['nell', 'plain']].map((keys) => nameOf(keys.map(personaOf)))).toEqual(['Nell', 'the librarian', 'the book club']);
  });

  it('can be told apart with the eyes closed, also on a phone with one voice', async () => {
    const { PERSONAS } = await open();
    expect(new Set(PERSONAS.map(({ voice }) => `${voice.rate} ${voice.pitch}`)).size).toBe(PERSONAS.length);
  });
});
