import { expect, it } from 'vitest';
import { stillOf } from '.';

const of = (label: string, is?: string) => stillOf({ kind: 'prop', label, is })?.replace(/^.*\/([a-z-]+)\.webp.*$/, '$1');

it('knows every ornament by what it is, also when somebody gave it a name', () => {
  expect(of('Owl')).toBe('owl');
  expect(of('Hedwig', 'Owl')).toBe('owl');
  expect(of('Box of books')).toBe('bookbox');
  expect(of('Chess knight', 'Wooden chess knight in foreground row')).toBe('knight-light');
  expect(of('Chess piece', 'Wooden chess piece in foreground row')).toBe('rook-light');
  expect(of('Black chess pieces', 'Row of approximately 15 black chess pieces in foreground')).toBe('row-dark');
});

it('leaves the photo to the rest, and to books', () => {
  expect(of('Red case with clasps')).toBeUndefined();
  expect(of('Chessboard')).toBeUndefined();
  expect(stillOf({ kind: 'book', label: 'The Owl Service' })).toBeUndefined();
});
