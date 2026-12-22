import { describe, expect, it } from 'vitest';
import { asksToList } from './listing';

describe('asked to put a book on the wish list', () => {
  it.each(['ok put that one on my wish list', 'Add it to the wishlist please', 'can you put them on our wish list', 'sit dit op my wenslys', 'put it on the wish-list'])('"%s"', (question) => {
    expect(asksToList(question)).toBe(true);
  });
  it.each(["what's on my wish list", 'should I put it on my wish list?', 'is it on the wish list', "don't add it to my wish list", 'take it off my wish list', 'put the kettle on'])('not "%s"', (question) => {
    expect(asksToList(question)).toBe(false);
  });
});
