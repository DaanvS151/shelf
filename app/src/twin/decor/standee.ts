/** An ornament nobody has modelled yet: its own photo, on a card that stands up by itself. */
import { BoxGeometry, Group, PlaneGeometry } from 'three';
import type { Kit, Ornament, Spec } from './kit';
import { spring } from './kit';

export default async function standee(spec: Spec, kit: Kit): Promise<Ornament> {
  const group = new Group();
  const [w, h] = spec.size;
  const card = new Group();
  const thick = 0.004;
  const edge = Math.min(w, h) * 0.05;
  const back = kit.mesh(new BoxGeometry(w, h, thick), kit.surface({ colour: '#f3efe6', rough: 0.8 }));
  back.position.set(0, h / 2, -thick / 2);
  card.add(back);
  const map = spec.photo ? await kit.photo(spec.photo).catch(() => undefined) : undefined;
  if (map) {
    const front = kit.mesh(new PlaneGeometry(w - 2 * edge, h - 2 * edge), kit.surface({ map, rough: 0.45 }));
    front.position.set(0, h / 2, 0.0004);
    card.add(front);
  }
  group.add(kit.shadow(w, 0.05), card);
  let t = 1;
  return {
    group,
    size: [w, h, 0.05],
    play() {
      if (t < 1) return;
      t = 0;
      kit.sound.puff();
    },
    step(dt) {
      if (t >= 1) return false;
      t = Math.min(1, t + dt / 1.1);
      card.rotation.y = kit.calm ? 0 : spring(t) * Math.PI * 2;
      card.position.y = kit.calm ? 0 : Math.sin(Math.PI * Math.min(1, t * 1.6)) * 0.03;
      return t < 1;
    },
  };
}
