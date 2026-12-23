/** The tall station clock on the blue wall. It shows the time; tapped, a whole day goes by in the room. */
import { BufferAttribute, BufferGeometry, Group, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector4, type CanvasTexture } from 'three';
import { printed } from './clock/face';
import { BORDER, flaking, frame, PAINT } from './clock/frame';
import { chance, clamp, mix, smooth, type Angle, type Kit, type Ornament, type Spec } from './kit';
import { join } from './musicbox/shapes';

const DAY = 24 * 60; // minutes
const ROUND = Math.PI * 2;
/** Seconds after the tap: from when it slows down, and when it is there. */
const [BRAKES, THERE, STILL] = [4.3, 5.4, 6.15];
const TOO_FAR = 3.6; // minutes it goes past the right time, and comes back from

const [HOUR, MINUTE] = [0.15, 0.224]; // how long the hands are

/** From where you see the clock and also what the light does to the books: in a wide window, and on a phone. */
const BROAD: Angle = { x: 2.55, y: 1.45, z: 0.55, d: 3.3, yaw: -0.45, pitch: 0.03 };
const TALL: Angle = { x: 2.78, y: 1.86, z: 0.745, d: 2.75, yaw: -0.61, pitch: 0.03 };

export default async function clock(spec: Spec, kit: Kit): Promise<Ornament> {
  const [w, h] = spec.size;
  const [wide, high] = [w - 2 * BORDER + 0.004, h - 2 * BORDER + 0.004];
  const group = new Group();
  const before = Math.max(spec.deepest - 0.013, 0.02); // so far the face is from the wall that it hangs on
  const paper = behindGlass(kit, await slowly(kit, [768, Math.round((768 * high) / wide)], printed(wide)), wide, high);
  const face = kit.mesh(new PlaneGeometry(wide, high).translate(0, h / 2, 0.0007), paper);
  const wood = kit.mesh(frame(w, h, -before).translate(0, h / 2, 0), kit.surface({ colour: '#d6d6d5', map: await slowly(kit, PAINT, flaking), rough: 0.72 }));
  const iron = { colour: '#1d1814', rough: 0.46, metal: 0.35, solid: 1 };
  const [short, long] = [kit.mesh(join(hand(HOUR, 1.18), boss().translate(0, 0, 0.0027)), kit.surface(iron)), kit.mesh(hand(MINUTE, 1), kit.surface(iron))];
  short.position.set(0, h / 2, 0.0035);
  long.position.set(0, h / 2, 0.0062);
  long.renderOrder = short.renderOrder = 1;
  group.add(new Group().add(wood, face, short, long).translateZ(before));

  const view = { ...BROAD };
  let across = 1; // how wide the window is for its height
  let t = -1;
  let dusk = 0;
  /** It was evening when it began: then the day comes and goes. */
  let late = false;
  let hours = 0;
  let ticks = 0;
  let was = 0;
  /** What is left to turn back when it is stopped half-way. */
  let left: { t: number; short: number; long: number } | undefined;

  /** Turns both hands, and lets the fast one become a blur. */
  const show = (hour: number, minute: number, went = 0) => {
    short.rotation.z = -hour;
    long.rotation.z = -minute;
    const blur = smooth(0.1, 0.45, went);
    (long.material as ShaderMaterial).uniforms.solid.value = 1 - blur;
    long.visible = blur < 1;
    paper.uniforms.hands.value.set(hour, minute, went, blur);
    // The shadows fall away from the window, and away from the lamp.
    paper.uniforms.fall.value.set(mix(-0.0057, -0.011, dusk), mix(0.0025, -0.006, dusk));
  };
  const showTime = (minutes: number, went = 0) => show(((minutes / 60) % 12) * (ROUND / 12), (minutes % 60) * (ROUND / 60), went);

  const tick = (pitch: number, loud: number) => kit.sound.knock(pitch, { loud });

  return {
    group,
    size: [w, h, spec.deepest],
    view,
    play() {
      if (t >= 0) return;
      Object.assign(view, across > 1 ? BROAD : TALL);
      [t, ticks, left] = [0, 0, undefined];
      late = dusk > 0.5;
      [was, hours] = [0, 0];
    },
    stop() {
      if (t < 0 || left || t > THERE) return;
      kit.books?.light();
      const now = minutesNow();
      const back = (from: number, to: number) => ((((from - to) % ROUND) + ROUND * 1.5) % ROUND) - ROUND / 2;
      left = { t: 0, short: back(-short.rotation.z, (now / 60) * (ROUND / 12)), long: back(-long.rotation.z, now * (ROUND / 60)) };
    },
    step(dt, seen) {
      dusk = seen.evening;
      across = seen.camera.aspect;
      const now = minutesNow();
      if (t < 0) {
        showTime(now);
        return false;
      }
      t += dt;
      if (left) {
        left.t += dt / 0.7;
        const rest = 1 - smooth(0, 1, left.t);
        show(((now / 60) % 12) * (ROUND / 12) + left.short * rest, (now % 60) * (ROUND / 60) + left.long * rest);
        if (left.t < 1) return true;
        t = -1;
        return false;
      }
      const dark = smooth(1.2, 2.9, t) * (1 - smooth(4.15, 5.2, t));
      // The day goes by in the room as well; for who prefers less movement it only gets dark and light again.
      if (kit.calm && t < 5.25) kit.books?.light(late ? 20 - 7 * dark : 13 + 7 * dark);
      if (!kit.calm) {
        const gone = passed(t);
        kit.books?.light((now + gone) / 60);
        showTime(now + gone, (Math.abs(gone - was) / 60) * ROUND);
        was = gone;
        // Every hour is heard as it goes by.
        const hour = Math.floor((now + gone) / 60) - Math.floor(now / 60);
        if (hour > hours) {
          hours = hour;
          tick(2250, 0.03);
        }
      } else showTime(now);
      const settled = t - THERE;
      if (ticks === 0 && settled > 0) (ticks = 1), tick(1900, 0.11);
      if (ticks === 1 && settled > 0.19) (ticks = 2), tick(1450, 0.09);
      if (t < STILL) return true;
      kit.books?.light();
      showTime(now);
      t = -1;
      return false;
    },
  };
}

function minutesNow(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

/** Minutes that have gone by on the face `t` seconds after the tap: a little back, a whole day on, and a small bounce. */
function passed(t: number): number {
  const top = 1 / (BRAKES / 3.2 + (THERE - BRAKES) / 2.6);
  const all = DAY + TOO_FAR;
  if (t < BRAKES) return ((top * BRAKES) / 3.2) * (t / BRAKES) ** 3.2 * all - 2.6 * Math.sin(Math.PI * clamp(t / 0.85)) ** 2;
  if (t < THERE) return (1 - ((top * (THERE - BRAKES)) / 2.6) * (1 - (t - BRAKES) / (THERE - BRAKES)) ** 2.6) * all;
  const after = t - THERE;
  return DAY + TOO_FAR * Math.exp(-6.5 * after) * Math.cos(16 * after) * (1 - smooth(0.45, STILL - THERE, after));
}

/** A large picture, drawn in short steps so nothing on the screen has to wait for all of it. */
async function slowly(kit: Kit, [width, height]: readonly [number, number], draw: (pen: CanvasRenderingContext2D) => Generator<void>): Promise<CanvasTexture> {
  const texture = kit.drawn(width, height, () => {});
  for (const _ of draw((texture.image as HTMLCanvasElement).getContext('2d')!)) await new Promise((go) => setTimeout(go));
  return texture;
}

/** The printed paper; its glass mirrors the room, and the hands leave their shadows on it, or their blur. */
function behindGlass(kit: Kit, map: CanvasTexture, wide: number, high: number): ShaderMaterial {
  const paper = kit.surface({ colour: '#c3c8ca', map, rough: 0.12 });
  Object.assign(paper.uniforms, { hands: { value: new Vector4() }, fall: { value: new Vector2() }, span: { value: new Vector2(wide, high) } });
  paper.fragmentShader = paper.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `
uniform vec4 hands; // how the hour and the minute hand are turned, how far the last one came, and how much it is a blur
uniform vec2 fall, span;
float under(vec2 p, float turn, float reach, float wide) {
  vec2 way = vec2(sin(turn), cos(turn));
  float along = dot(p, way), aside = abs(p.x * way.y - p.y * way.x);
  float leaf = (along / reach - 0.715) * 13.0;
  float half_ = wide * (smoothstep(1.02, 0.55, along / reach) + 1.5 * exp(-leaf * leaf));
  return smoothstep(half_ + 0.005, half_ - 0.003, aside) * smoothstep(-0.012, 0.0, along) * smoothstep(reach + 0.004, reach - 0.012, along);
}
void main() {`,
    )
    .replace(
      'vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);',
      /* glsl */ `
  vec2 p = (vUv - 0.5) * span;
  float hour = under(p - fall, hands.x, ${HOUR.toFixed(3)}, 0.0066);
  float minute = under(p - fall * 1.25, hands.y, ${MINUTE.toFixed(3)}, 0.0056) * (1.0 - hands.w);
  float middle = smoothstep(0.021, 0.012, length(p - fall));
  base *= 1.0 - 0.5 * max(max(hour, minute), middle);
  float far = length(p), leaf = (far / ${MINUTE.toFixed(3)} - 0.715) * 13.0;
  float swept = mod(atan(p.x, p.y) - hands.y + hands.z, 6.28318);
  float broad = (0.011 + 0.018 * exp(-leaf * leaf)) * smoothstep(${MINUTE.toFixed(3)}, ${(MINUTE * 0.8).toFixed(3)}, far);
  base *= 1.0 - hands.w * step(swept, hands.z) * min(broad / (far * max(hands.z, 1e-3)), 0.92);
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);`,
    );
  return paper;
}

/** A forged hand with a leaf near its end, pointing up; the ridge along its middle catches the light. */
function hand(long: number, stout: number): BufferGeometry {
  const shape = [[0, 6], [0.12, 5.4], [0.35, 6], [0.54, 5.2], [0.62, 4.7], [0.66, 8], [0.7, 12.6], [0.735, 12.8], [0.78, 8.4], [0.83, 4.6], [0.9, 2.6], [1, 0.5]] as const;
  const position: number[] = [];
  const index: number[] = [];
  const rows = 34;
  for (let n = 0; n <= rows; n++) {
    const at = n / rows;
    const k = Math.min(shape.length - 2, shape.findLastIndex(([from]) => at >= from));
    const [a, b] = [shape[k], shape[k + 1]];
    const half = mix(a[1], b[1], smooth(0, 1, (at - a[0]) / (b[0] - a[0]))) * 0.001 * stout;
    const rough = (side: number) => 1 + 0.16 * (chance(n * 1.7 + side + stout) - 0.5);
    position.push(-half * rough(1), at * long, 0, 0.0004 * (chance(n + stout) - 0.5), at * long, Math.min(0.0026, half * 0.5), half * rough(2), at * long, 0);
    if (n) for (const s of [0, 1]) index.push(3 * n + s - 3, 3 * n + s - 2, 3 * n + s, 3 * n + s - 2, 3 * n + s + 1, 3 * n + s);
  }
  const iron = new BufferGeometry();
  iron.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  iron.setAttribute('uv', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  iron.setIndex(index);
  iron.computeVertexNormals();
  return iron;
}

const boss = () => new SphereGeometry(0.0145, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.38);
