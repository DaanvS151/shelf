import { expect, test } from 'vitest';
import { printed } from './printed';

test('quotation marks are set as a printer sets them', () => {
  expect(printed(`She says "Hell". He's shocked ("quite") and 'odd'.`)).toBe('She says “Hell”. He’s shocked (“quite”) and ‘odd’.');
});
