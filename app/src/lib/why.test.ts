import { expect, it } from 'vitest';
import { plainly } from './why';

it.each([
  ["Spine reads 'HOE OM TE SKRYWE', with no exact database record for that title.", 'The spine says “HOE OM TE SKRYWE”, so it is probably It.'],
  ['Spine reads DIE SUIDER-KRUIS / KARIN; no database record matches that pairing, so committed as read for checking.', 'The spine says “DIE SUIDER-KRUIS / KARIN”, so it is probably It.'],
  ["Spine clearly reads 'Die Uile • Omnibus 1 | Cor Dirks'; databases list individual titles.", 'The spine says “Die Uile · Omnibus 1 · Cor Dirks”, so it is probably It.'],
  ["Spine reads 'THE HOLY QUR'AN | English translation', matching the King Fahd Holy Qur'an edition record.", "The spine says “THE HOLY QUR'AN · English translation”, so it is probably It."],
  ['Spine reads D.H. LAWRENCE on an ornate gilt omnibus, with its small contents list illegible.', 'The spine says “D.H. LAWRENCE”, so it is probably It.'],
  ["Cover reads 'HUISgenoot kboek wenresepte', left edge hidden", 'The cover says “HUISgenoot kboek wenresepte”, so it is probably It.'],
  ['The spine reads "Dune M"', 'The spine says “Dune M”, so it is probably It.'],
  ['Dune stood here. The spine now reads "Dune M…".', 'Dune stood here. The spine now reads "Dune M…".'],
  ['From what you said: "the blue one, by Karin"', 'From what you said: "the blue one, by Karin".'],
  ['Truncated slipcase side sits with Dover volumes, matching the 12-volume Dover set.', 'Truncated slipcase side sits with Dover volumes, matching the 12-volume Dover set.'],
  ['A slim red book; no catalogue record found.', 'A slim red book.'],
  ['No database record matches.', undefined],
])('%s', (why, said) => expect(plainly(why, 'It')).toBe(said));

it('says only what is on it when nobody has an idea', () => {
  expect(plainly('Spine reads WORLD')).toBe('The spine says “WORLD”.');
});
