import { describe, expect, it } from 'vitest';
import { kindOf, NAMELESS, renamed, whatIs } from './kinds';

describe('which ornament it is', () => {
  it('goes by what it is, whatever it is called', () => {
    expect(kindOf({ label: 'Brass owl' })).toBe('owl');
    expect(kindOf({ is: 'Brass owl', label: 'Hedwig' })).toBe('owl');
    expect(kindOf({ is: 'Brass owl', label: 'My music box' })).toBe('owl');
    expect(kindOf({ is: 'Garden gnome', label: 'Bilbo' })).toBe('standee');
    expect(kindOf({ label: 'Something round, out of focus' })).toBeUndefined();
  });

  it('tells the box that passes for books from the other boxes', () => {
    expect(kindOf({ is: 'Decorative box made to look like four book spines', label: 'Box of books' })).toBe('bookbox');
    expect(kindOf({ label: 'Dark wooden box' })).toBe('musicbox');
  });

  it('goes by the name when nobody modelled what it is', () => {
    expect(kindOf({ is: 'Wooden figurine', label: 'Little owl' })).toBe('owl');
  });

  it('takes nothing from the title of what is no book', () => {
    expect(kindOf({ is: NAMELESS, label: 'The Keys of the Kingdom' })).toBe('standee');
    expect(whatIs({ is: NAMELESS, label: 'The Keys of the Kingdom' })).toBeUndefined();
  });
});

describe('another name', () => {
  it.each([
    [{ label: 'Owl' }, 'Hedwig', 'Owl'],
    [{ is: 'Owl', label: 'Hedwig' }, 'Archimedes', 'Owl'],
    [{ is: 'Wooden figurine', label: 'Little owl' }, 'Hedwig', 'Little owl'],
    [{ is: NAMELESS, label: 'Suiderkruis' }, 'Cigar box', 'Cigar box'],
    [{}, 'Candle', 'Candle'],
  ])('%o called %s is still %s', (item, name, is) => {
    expect(renamed(item, name)).toEqual({ label: name, is });
  });
});
