import { compose } from './compose';
import { Stage } from './stage';
const q = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas')!;
Object.assign(canvas.style, { width: '100vw', height: '100vh' });
const openings = q.get('r') ? JSON.parse(q.get('r')!) : [
  { place: 'sea', time: 'night', things: [{ what: 'ship' }, { what: 'whale tail', at: 'left' }, { what: 'lighthouse', at: 'right' }], say: '' },
  { place: 'forest', time: 'dusk', weather: 'wind', things: [{ what: 'cabin', at: 'right' }, { what: 'deer', at: 'left' }, { what: 'fox', at: 'right' }], say: '' },
  { place: 'sea', time: 'day', weather: 'rain', things: [{ what: 'ship' }], say: '' },
];
const cover = q.get('cover') ? Object.assign(new Image(), { src: q.get('cover') }) : undefined;
await cover?.decode();
const stage = new Stage(canvas, { tall: 1.45, cover, cloth: '#5b2430' });
stage.resize(innerWidth, innerHeight, devicePixelRatio);
const t = performance.now();
await stage.fill(openings.map((o: never, n: number) => compose(o, (q.get('seed') ?? 'a') + n)));
console.info('filled in', performance.now() - t, stage.renderer.info.render);
if (q.has('run')) { stage.run(); stage.turn(1); }
Object.assign(window, { stage, go: (at: number, seconds = 0) => { Object.assign(stage, { at, goal: at }); for (let t = 0; t < seconds; t += 0.012) stage.step(0.012); stage.step(0.001); stage.draw(); return [stage.renderer.info.render.calls, stage.renderer.info.render.triangles]; } });
