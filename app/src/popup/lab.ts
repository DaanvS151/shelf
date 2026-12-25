import { compose } from './compose';
import { Stage } from './stage';
const q = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas')!;
Object.assign(canvas.style, { width: '100vw', height: '100vh' });
const openings = q.get('r') ? JSON.parse(q.get('r')!) : [
  { place: 'sea', time: 'night', things: [{ what: 'ship' }, { what: 'whale tail', at: 'left' }, { what: 'lighthouse', at: 'right' }], say: '' },
  { place: 'forest', time: 'dusk', things: [{ what: 'cabin', at: 'right' }, { what: 'deer', at: 'left' }, { what: 'fox', at: 'right' }], say: '' },
  { place: 'sea', time: 'day', things: [{ what: 'ship' }], say: '' },
];
const stage = new Stage(canvas, { tall: 1.45, cover: q.get('cover') ?? undefined, cloth: '#5b2430' }, openings.map((o: never, n: number) => compose(o, (q.get('seed') ?? 'a') + n)));
stage.resize(innerWidth, innerHeight, devicePixelRatio);
if (q.has('run')) { stage.run(); stage.goal = 1; }
Object.assign(window, { stage, go: (at: number, seconds = 0) => { stage.at = stage.goal = at; for (let t = 0; t < seconds; t += 0.012) stage.step(0.012); stage.step(0.001); stage.draw(); } });
