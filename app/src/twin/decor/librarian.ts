/** A librarian in the bookcase, cut out of paper. Tap one, and they tell you something about a book near them, or about themselves. */
import { Group } from 'three';
import { Chatter, type Lines } from './chess/chatter';
import { mix, type Kit, type Ornament, type Spec } from './kit';
import { Paper } from './paper';

export default async function librarian({ label: who, size: [wide, high], notes = [], left = false, turn = 0 }: Spec, kit: Kit): Promise<Ornament> {
  const group = new Group();
  const paper = new Paper(kit, high, 0, left, kit.wake);
  const atEase = turn % 2 ? 'read' : 'rest';
  paper.show(who, atEase);
  paper.stand(true);
  group.add(paper.group);
  const { default: lines } = await (import('./chirps.json') as Promise<{ default: Lines }>);
  const chatter = new Chatter(lines);
  let [said, busy] = [0, 0];
  return {
    group,
    size: [wide, high, 0.03],
    play() {
      // Two about books here, then one about themselves; a slip can go with its book.
      const slip = notes.length && said % 3 !== 2 ? notes[(said - Math.floor(said / 3)) % notes.length] : undefined;
      said++;
      chatter.begin();
      const text = slip?.text ?? chatter.say(who, 'shelf');
      if (!text) return;
      busy = 1.6;
      paper.show(who, slip ? 'show' : 'rest');
      kit.sound.puff();
      kit.speak({ who, text, slip: slip?.id });
    },
    stop() {
      kit.speak();
      paper.show(who, atEase);
    },
    step(dt, { evening }) {
      paper.light(mix(1.1, 1.9, evening)); // a little more than the shelf gets, or nobody sees them
      busy = Math.max(0, busy - dt);
      return paper.step(dt) || busy > 0;
    },
    mouth: () => paper.mouth(),
  };
}
