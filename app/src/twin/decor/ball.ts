/** The big silver exercise ball. It takes a breath, jumps off its tub and bounces along the bookcase; the books feel it. */
import { BufferAttribute, CircleGeometry, Group, Matrix3, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Sphere, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { clamp, mix, smooth, type Kit, type Ornament, type Spec } from './kit';
import { join } from './musicbox/shapes';

const R = 0.325;
const FALL = 9.8;
const UP = new Vector3(0, 1, 0);
/** In the room it lies on a tub, 29 cm above the floor, and sinks a centimetre into the lid. */
const TUB = 0.29;
const LID = 0.01;

/** Where it touches down: how deep it gives way there, and how high it jumps from there to the next place. */
interface Touch {
  x: number;
  z: number;
  ground: number;
  dip: number;
  up: number;
  /** Turns round its own height on the way to the next place. */
  twirl?: number;
}

/** The same with its times: it touches the ground, lies at its deepest, and leaves again. */
interface Timed extends Touch {
  lands: number;
  deep: number;
  leaves: number;
  /** Speed at which it comes down and goes up. */
  down: number;
  off: number;
}

const BREATH = 0.62;

/** Along the bookcase to the right, one great leap at the far end, and back. */
const ALONG: Touch[] = [
  { x: 0, z: 0, ground: LID, dip: 0.13, up: 0.34 },
  { x: 0.8, z: 0.27, ground: -TUB, dip: 0.12, up: 0.5 },
  { x: 1.46, z: 0.38, ground: -TUB, dip: 0.11, up: 0.55 },
  { x: 2.12, z: 0.33, ground: -TUB, dip: 0.16, up: 0.95, twirl: 1 },
  { x: 2.12, z: 0.33, ground: -TUB, dip: 0.15, up: 0.56 },
  { x: 1.4, z: 0.4, ground: -TUB, dip: 0.115, up: 0.48 },
  { x: 0.76, z: 0.29, ground: -TUB, dip: 0.12, up: 0.3 },
  { x: 0, z: 0, ground: LID, dip: 0.085, up: 0 },
];

/** Higher and higher on the spot, then calmer. */
const HERE: Touch[] = [0.1, 0.24, 0.43, 0.43, 0.2, 0.07, 0].map((up, n) => ({ x: 0, z: 0, ground: 0, dip: [0.12, 0.095, 0.13, 0.15, 0.13, 0.095, 0.06][n], up, twirl: n === 2 ? 1 : 0 }));

/** Gives every touch its times. `start` is when it is at its deepest for the first time. */
function timed(touches: Touch[], start: number): Timed[] {
  const top = touches.map((t, n) => Math.max(t.ground, touches[n + 1]?.ground ?? -Infinity) + t.up);
  const out: Timed[] = [];
  touches.forEach((t, n) => {
    const before = out[n - 1];
    const off = n < touches.length - 1 ? Math.sqrt(2 * FALL * (top[n] - t.ground)) : 0;
    const down = before ? Math.sqrt(2 * FALL * (top[n - 1] - t.ground)) : 0;
    const lands = before ? before.leaves + (before.off + down) / FALL : 0;
    const deep = before ? lands + (t.dip * Math.PI) / 2 / down : start;
    out.push({ ...t, off, down, lands, deep, leaves: off ? deep + (t.dip * Math.PI) / 2 / off : Infinity });
  });
  return out;
}

export default function ball(_: Spec, kit: Kit): Ornament {
  const { alone, mood } = kit.where;
  const home = alone ? 0 : LID;
  const group = new Group();
  const shape = body();
  const skin = kit.drawn(...SKIN, ribbed);
  const vinyl = satin(kit.surface({ colour: alone ? '#6d6b69' : '#62666c', map: skin, relief: { map: skin, height: 0.005 }, metal: 0.72, rough: 0.8 }));
  const mesh = kit.mesh(shape, vinyl);
  const shade = shadow(kit);
  shade.position.y = (alone ? 0 : -TUB) + 0.0015;
  group.add(shade, mesh);

  const at = { x: 0, y: 0, z: 0, dip: 0 };
  const rest = { x: 0, y: home + R - 0.008, z: 0, dip: 0.008 };
  const go = new Vector3();
  const turn = new Quaternion();
  const bend = bender(shape);
  let course: Timed[] = [];
  let t = -1;
  let spun = 0;
  let next = 1;
  /** How long it wobbles at the end: shorter when it was called back. */
  let wobble = 1.75;
  /** What is left of where it was when it was called back. */
  let left = { x: 0, y: 0, dip: 0, z: 0 };

  const lie = () => {
    t = -1;
    Object.assign(at, rest);
    turn.identity();
    draw(1, 1);
  };

  /** Puts it where it is at this moment; how it is turned follows from the way it rolls. */
  const follow = (dt: number) => {
    const { x, z } = at;
    const last = course.length - 1;
    const n = Math.max(0, course.findLastIndex((c) => t >= c.lands));
    const here = course[n];
    const after = course[n + 1];
    const deepest = here.ground + R;
    let y: number;
    let dip = 0;
    let twirl = 0;
    let jelly = 0;
    if (t < here.deep) {
      dip = n ? here.dip * Math.sin(((t - here.lands) / (here.deep - here.lands)) * (Math.PI / 2)) : breath(t / here.deep) * here.dip;
      y = deepest - dip;
    } else if (n === last) {
      // It comes to rest: a few small bounces, each less than the one before.
      const late = t - here.deep;
      dip = mix(here.dip * Math.exp(-3.4 * late) * Math.cos((late * here.down) / here.dip), rest.dip, smooth(0, wobble * 0.5, late));
      y = deepest - dip;
    } else if (t < here.leaves) {
      dip = here.dip * Math.cos(((t - here.deep) / (here.leaves - here.deep)) * (Math.PI / 2));
      y = deepest - dip;
    } else {
      const late = t - here.leaves;
      y = deepest + here.off * late - (FALL / 2) * late * late;
      jelly = 0.05 * Math.sin(late * 34) * Math.exp(-late * 6);
      twirl = (here.twirl ?? 0) * Math.PI * 2 * smooth(0, after.lands - here.leaves, late);
    }
    // From place to place at an even pace; it changes its mind only while it touches the ground.
    const way = (axis: 'x' | 'z') => {
      const pace = (from: number, to: number) => (course[to] && from >= 0 ? (course[to][axis] - course[from][axis]) / (course[to].deep - course[from].deep) : 0);
      const [came, goes] = [pace(n - 1, n), pace(n, n + 1)];
      const past = t - here.deep;
      const settle = n === last && axis === 'x' ? (alone ? 0.012 : -0.06) * Math.sin(Math.max(0, past) * 6.4) * Math.exp(-2.1 * Math.max(0, past)) * (1 - smooth(wobble * 0.6, wobble * 0.97, past)) : 0;
      return here[axis] + past * mix(n === last && past > 0 ? came * Math.exp(-past * 30) : came, goes, smooth(here.lands, Math.min(here.leaves, here.deep + 0.2), t)) + settle;
    };
    const soon = Math.exp(-t * 7);
    const was = at.y;
    at.x = way('x') + left.x * soon;
    at.z = way('z') + left.z * soon;
    at.y = y + left.y * soon;
    at.dip = dip + left.dip * soon;
    go.set(at.x - x, at.y - was, at.z - z);
    roll(go.x, go.z);
    if (twirl !== spun) turn.premultiply(quarter.setFromAxisAngle(UP, twirl - spun));
    spun = twirl;
    if (n === last) turn.slerp(still, smooth(wobble * 0.28, wobble * 0.86, t - here.deep));
    const speed = dt > 0 ? go.length() / dt : 0;
    draw(1 + 0.017 * Math.min(speed, 5), 1 + jelly - (0.46 * at.dip) / R);
  };

  const quarter = new Quaternion();
  const still = new Quaternion();
  const axis = new Vector3();
  const roll = (dx: number, dz: number) => {
    const far = Math.hypot(dx, dz);
    if (far > 1e-6) turn.premultiply(quarter.setFromAxisAngle(axis.set(dz / far, 0, -dx / far), far / R));
  };

  /** `long`: stretched along its way; `tall`: pressed together, or not. */
  const draw = (long: number, tall: number) => {
    mesh.position.set(at.x, at.y, at.z);
    axis.copy(go.lengthSq() > 1e-9 ? go : UP).normalize();
    bend(turn, axis, long, tall, at.dip > 0 ? at.dip - R : -9);
    const ground = alone ? 0 : -TUB;
    const { uniforms } = shade.material;
    shade.position.x = at.x;
    shade.position.z = at.z;
    // Fainter with height, but not as fast as it really would be: the eye needs it to see where the ball will land.
    uniforms.high.value = R * 0.7 + 0.6 * Math.max(0, at.y - ground - R * 0.7);
    // On the tub there is no shadow of it on the floor.
    uniforms.strength.value = (alone ? 0.62 : 0.95 * smooth(0.3, 0.62, Math.hypot(at.x, at.z))) * (1 - mood.aside.value);
    shade.visible = uniforms.strength.value > 0;
  };
  lie();

  const land = (touch: Timed) => {
    const hard = clamp(touch.down / 4.2);
    kit.sound.thud(mix(104, 74, hard), { loud: mix(0.12, 0.42, hard) });
    const place = group.localToWorld(new Vector3(touch.x, touch.ground, touch.z));
    kit.books?.hop(place.x, place.y + 0.12, mix(0.008, 0.042, hard));
  };

  const begin = (touches: Touch[], start: number, end: number) => {
    wobble = end;
    course = timed(touches, start);
    t = 0;
    next = 1;
    spun = 0;
  };

  let glow = -1;
  /** Faster when somebody turned to something else and there is nothing left to jump. */
  let hurry = 1;
  return {
    group,
    size: [2 * R, 2 * R, 2 * R],
    view: alone ? undefined : { x: 0.95, y: 1.05, z: 0, d: 4.55, yaw: 0, pitch: 0.05 },
    play() {
      if (t >= 0 || glow >= 0) return;
      hurry = 1;
      if (kit.calm) glow = 0;
      else {
        left = { x: 0, y: 0, z: 0, dip: 0 };
        begin(alone ? HERE : ALONG, BREATH, 1.75);
        kit.sound.puff({ low: 240, high: 700, loud: 0.05, attack: 0.3, decay: 0.3 });
      }
    },
    stop() {
      if (t < 0 || next >= course.length - 1) {
        if (glow >= 0) glow = Math.max(glow, 1 - glow); // as bright as it is now, but on its way out
        hurry = 2;
        return;
      }
      const now = { ...at };
      const up = Math.max(0.1, now.y - R - home + 0.06);
      // One leap home from wherever it is.
      begin([{ x: now.x, z: now.z, ground: now.y - R, dip: 0, up: up + Math.max(0, home - now.y + R) * 0.2 }, { x: 0, z: 0, ground: home, dip: 0.07, up: 0 }], 0, 0.6);
      left = { x: 0, y: 0, z: 0, dip: now.dip };
    },
    step(dt) {
      if (glow >= 0) {
        glow = Math.min(1, glow + (dt * hurry) / 3.4);
        const full = Math.sin(Math.PI * glow) ** 2;
        mesh.scale.setScalar(1 + 0.03 * full);
        mesh.position.y = at.y + 0.03 * R * full;
        vinyl.uniforms.glow.value.setScalar(0.07 * full);
        if (glow >= 1) glow = -1;
        return glow >= 0;
      }
      if (t < 0) {
        shade.material.uniforms.strength.value = alone ? 0.62 : 0;
        return false;
      }
      t += dt * hurry;
      while (next < course.length && t >= course[next].lands) land(course[next++]);
      if (t > course[course.length - 1].deep + wobble) {
        lie();
        return false;
      }
      follow(dt);
      return true;
    },
  };
}

/** In and a little fuller, out, and down for the jump. */
const breath = (t: number) => -0.16 * Math.sin(Math.PI * smooth(0, 0.5, t)) * (1 - smooth(0.42, 0.6, t)) + smooth(0.45, 1, t);

/** Silver vinyl: the light lies on it as one broad soft sheen, and it is dark towards the edge. */
function satin(vinyl: ShaderMaterial): ShaderMaterial {
  vinyl.fragmentShader = vinyl.fragmentShader
    .replace(
      'gl_FragColor = vec4(seen, solid);',
      /* glsl */ `seen += light * base * (2.0 * pow(max(dot(n, normalize(l + v)), 0.0), 11.0) + 0.7 * pow(max(dot(n, v), 0.0), 3.0));
  gl_FragColor = vec4(seen, solid);`,
    )
    // From afar the ribs are finer than the dots of the screen: then they are only drawn, not in relief, and at last hardly there.
    .replace('base *= drawn.rgb;', `base *= mix(drawn.rgb, vec3(0.76), 0.75 * smoothstep(2.4, 6.0, fwidth(vUv.y) * ${SKIN[1]}.0));`)
    .replace('* high);', `* high * smoothstep(3.2, 1.1, fwidth(vUv.y) * ${SKIN[1]}.0));`);
  return vinyl;
}

/** The ball with its valve, turned so that the ribs run as in the photo. */
function body(): BufferGeometry {
  const round = new SphereGeometry(R, 88, 60);
  round.applyQuaternion(new Quaternion().setFromUnitVectors(UP, new Vector3(0.92, -0.2, -0.3).normalize()));
  const valve = new CircleGeometry(0.009, 16);
  const spots = valve.getAttribute('uv');
  for (let i = 0; i < spots.count; i++) spots.setXY(i, (spots.getX(i) * PLUG) / SKIN[0], 1 - ((1 - spots.getY(i)) * PLUG) / SKIN[1]);
  const at = new Vector3(0.36, -0.4, 0.84);
  valve.applyMatrix4(new Matrix4().lookAt(at, new Vector3(), UP).setPosition(at.clone().setLength(R + 0.0012)));
  return join(round, valve);
}

const SKIN = [256, 1024] as const;
/** The picture of the valve sits in a corner of the skin that lies at the pole, where nobody sees it. */
const PLUG = 18;

/** The skin: silver with fine ribs all round, and two smooth seams where they stop. */
function ribbed(pen: CanvasRenderingContext2D) {
  const [w, h] = SKIN;
  pen.fillStyle = '#e2e2e2';
  pen.fillRect(0, 0, w, h);
  for (let side = -1; side <= 1; side += 2) {
    for (let n = 0; n < 11; n++) {
      const y = (0.5 + (side * (6.5 + n * 7.2)) / 180) * h;
      pen.fillStyle = '#ffffff';
      pen.fillRect(0, y - 1.6, w, 2.6);
      pen.fillStyle = '#a4a4a4';
      pen.fillRect(0, y + 1, w, 2.4);
    }
  }
  pen.fillStyle = '#e2e2e2';
  for (const u of [0.35, 0.85]) {
    for (let y = 0; y < h; y += 4) {
      const wide = Math.min(1, 0.022 / Math.max(0.05, Math.sin((y / h) * Math.PI)));
      pen.fillRect((u - wide / 2) * w, y, wide * w, 4);
    }
  }
  for (const [radius, tone] of [[9, '#8d8d8d'], [7.4, '#ffffff'], [4.2, '#6f6f6f'], [3.2, '#f4f4f4']] as const) {
    pen.fillStyle = tone;
    pen.beginPath();
    pen.arc(PLUG / 2, PLUG / 2, radius, 0, Math.PI * 2);
    pen.fill();
  }
}

/** Bends the round shape to what it goes through: stretched, pressed, and flat where it touches the ground. */
function bender(shape: BufferGeometry) {
  const [position, normal] = [shape.getAttribute('position') as BufferAttribute, shape.getAttribute('normal') as BufferAttribute];
  const [round, outward] = [Float32Array.from(position.array), Float32Array.from(normal.array)];
  shape.boundingSphere = new Sphere(new Vector3(), R * 1.3);
  const [pull, press, m, n] = [new Matrix3(), new Matrix3(), new Matrix3(), new Matrix3()];
  const turned = new Matrix4();
  return (turn: Quaternion, along: Vector3, long: number, tall: number, floor: number) => {
    m.setFromMatrix4(turned.makeRotationFromQuaternion(turn)).premultiply(pulled(along, long, pull)).premultiply(pulled(UP, tall, press));
    const a = m.elements;
    const b = n.copy(m).invert().transpose().elements;
    const [p, q] = [position.array, normal.array];
    for (let i = 0; i < round.length; i += 3) {
      const [x, y, z] = [round[i], round[i + 1], round[i + 2]];
      const [nx, ny, nz] = [outward[i], outward[i + 1], outward[i + 2]];
      const high = a[1] * x + a[4] * y + a[7] * z;
      p[i] = a[0] * x + a[3] * y + a[6] * z;
      p[i + 1] = Math.max(floor, high);
      p[i + 2] = a[2] * x + a[5] * y + a[8] * z;
      const flat = high < floor;
      q[i] = flat ? 0 : b[0] * nx + b[3] * ny + b[6] * nz;
      q[i + 1] = flat ? -1 : b[1] * nx + b[4] * ny + b[7] * nz;
      q[i + 2] = flat ? 0 : b[2] * nx + b[5] * ny + b[8] * nz;
    }
    position.needsUpdate = normal.needsUpdate = true;
  };
}

/** Longer in one direction, and that much thinner in the others. */
function pulled({ x, y, z }: Vector3, long: number, out: Matrix3): Matrix3 {
  const wide = 1 / Math.sqrt(long);
  const k = long - wide;
  return out.set(wide + k * x * x, k * x * y, k * x * z, k * x * y, wide + k * y * y, k * y * z, k * x * z, k * y * z, wide + k * z * z);
}

/** What the ball takes away of the light on the floor: sharp where it touches, wide and faint when it is up. */
function shadow(kit: Kit): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = kit.keep(
    new ShaderMaterial({
      uniforms: { high: { value: R }, strength: { value: 0 } },
      vertexShader: /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float high, strength;
varying vec2 vAt;
void main() {
  float r = ${R.toFixed(3)};
  float away = dot(vAt, vAt);
  float hidden = r * r * high / pow(away + high * high, 1.5); // the share of the sky behind the ball
  float edge = 1.0 - smoothstep(0.35, 1.0, sqrt(away) / (r * 2.6));
  gl_FragColor = vec4(0.0, 0.0, 0.0, min(hidden, 1.0) * edge * strength);
}`,
      transparent: true,
      depthWrite: false,
    }),
  );
  const plane = new Mesh(kit.keep(new PlaneGeometry(R * 5.2, R * 5.2)), material);
  plane.rotation.x = -Math.PI / 2;
  plane.renderOrder = 1;
  return plane;
}
