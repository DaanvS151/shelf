/** The bronze Buddha. A singing bowl sounds; light comes up behind him like a morning, a ring of it spreads, a few petals of light rise and dissolve. He himself is still. */
import { AddEquation, Color, CustomBlending, Euler, Group, InstancedMesh, MeshBasicMaterial, OneFactor, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial, SrcAlphaFactor, Vector3, ZeroFactor, type Texture } from 'three';
import { curl, form } from './buddha/form';
import { BRONZE, RELIEF } from './buddha/shape';
import { pictured } from './buddha/unpack';
import { chance, mix, smooth, Swarm, type Kit, type Ornament, type Spec } from './kit';

/** Light that only adds, also where the page behind the picture shows through. */
const LIGHT = { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

const FADES = 4.1;
const END = 7;
const RING = 3.8;
/** Dark bronze: what the picture of its colour is multiplied with. */
const DARK = [0.36, 0.34, 0.31] as const;
const HAIR = [0.092, 0.071, 0.045] as const;

interface Ring {
  sprite: Sprite;
  age: number;
  strength: number;
}

export default async function buddha(spec: Spec, kit: Kit): Promise<Ornament> {
  const [{ body, curls, high }, bronze, relief] = await Promise.all([form(), pictured(BRONZE), pictured(RELIEF, false)]);
  [bronze, relief].forEach((t) => kit.keep(t));
  const { alone } = kit.where;
  const s = spec.size[1] / high;
  const group = new Group();
  const figure = new Group();
  figure.scale.setScalar(s);
  // On the shelf he looks a little to the left, as he really does; on his own page everything is turned already.
  if (!alone) figure.rotation.y = -0.3;

  // Drawn after the light behind him (`solid`), so that it stays behind him wherever it is.
  const metal = { metal: 0.76, rough: 0.46, tinted: true, solid: 1 };
  const skin = kit.surface({ ...metal, colour: DARK, map: bronze, relief: { map: relief, height: 0.0014 * s } });
  const hair = kit.surface({ ...metal, colour: HAIR });
  const still = kit.mesh(body, skin);
  const knobs = new InstancedMesh(kit.keep(curl()), hair, curls.length);
  curls.forEach((at, n) => knobs.setMatrixAt(n, at));
  knobs.frustumCulled = false;
  still.renderOrder = knobs.renderOrder = 3;
  figure.add(still, knobs);
  const shade = kit.shadow(0.128 * s, 0.076 * s, 0.7);
  shade.rotation.z = figure.rotation.y;
  group.add(shade, figure);

  // ------------------------------------------------------------------ the light
  // Straight behind him as one looks at him; on his page he is turned.
  const [deep, middle, beside] = [alone ? -0.03 : 0.054 * s, 0.118 * s, alone ? -0.01 : 0];
  const glow = (picture: Texture, order: number) => {
    const sprite = new Sprite(kit.keep(new SpriteMaterial({ map: picture, ...LIGHT, opacity: 0 })));
    sprite.renderOrder = order;
    sprite.visible = false;
    group.add(sprite);
    return sprite;
  };
  const dawn = glow(kit.drawn(256, 256, morning), 2);
  const circle = kit.drawn(512, 512, ring);
  const rings: Ring[] = [0, 1, 2, 3].map(() => ({ sprite: glow(circle, 2), age: Infinity, strength: 0 }));
  const edge = rim(kit);
  const lit = [kit.mesh(body, edge), new InstancedMesh(knobs.geometry, edge, curls.length)] as const;
  curls.forEach((at, n) => lit[1].setMatrixAt(n, at));
  lit.forEach((mesh) => {
    mesh.renderOrder = 4;
    mesh.visible = mesh.frustumCulled = false;
    figure.add(mesh);
  });
  const leaf = kit.keep(new MeshBasicMaterial({ map: kit.drawn(96, 160, petal), ...LIGHT, side: 2 }));
  const petals = new Swarm(kit.keep(new PlaneGeometry(0.6, 1)), leaf, 14, true);
  petals.mesh.renderOrder = 5;
  petals.mesh.visible = false;
  group.add(petals.mesh);

  let t = -1;
  /** How bright it is now; it follows what it should be, so a second stroke never makes it jump. */
  let bright = 0;
  let hush = 1;
  let ending = false;
  const tint = new Color();
  const warm = new Color('#ffcf8a');

  const strike = () => {
    t = 0;
    ending = false;
    // One bowl: two tones so close together that they beat.
    kit.sound.bell(261.6, { loud: 0.17, decay: 6.4 });
    kit.sound.bell(263.1, { loud: 0.09, decay: 6.8 });
    if (kit.calm) return;
    const free = rings.filter((r) => r.age >= RING);
    free.slice(0, 2).forEach((r, n) => Object.assign(r, { age: n * -1.15, strength: n ? 0.45 : 0.85 }));
    for (let n = 0; n < 7; n++) {
      const a = [-1.15, 0.95, -0.8, 1.35, 0.7, -1.6, 1.65][n];
      petals.add({
        at: new Vector3(Math.sin(a) * 0.078 * s, (0.03 + 0.012 * chance(n)) * s, (alone ? 0.02 : 0.062) * s + Math.cos(a) * 0.03 * s),
        turn: new Euler(-0.3 + chance(n + 3) * 0.6, a * 0.3 + (alone ? 0.32 : 0), -a * 0.55, 'YXZ'),
        size: (0.021 + 0.008 * chance(n + 5)) * s,
        life: 5.6,
        own: [0.75 + n * 0.23, chance(n + 9) * 6.28, a],
        tint: tint.setRGB(0, 0, 0),
      });
    }
  };

  const rest = () => {
    t = -1;
    bright = 0;
    rings.forEach((r) => (r.age = Infinity));
    show();
  };

  /** Puts the light where it is at this moment. */
  const show = () => {
    const on = t >= 0;
    dawn.visible = on;
    lit.forEach((mesh) => (mesh.visible = on));
    petals.mesh.visible = on && petals.bits.length > 0;
    // It rises as it grows.
    const up = smooth(0, 1, bright);
    dawn.position.set(beside, mix(0.03, middle / s, up) * s, deep);
    dawn.scale.setScalar(mix(0.2, 0.37, up) * s);
    dawn.material.opacity = 0.9 * bright;
    edge.uniforms.strength.value = bright;
    skin.uniforms.colour.value.set(DARK[0] * (1 + 0.8 * bright), DARK[1] * (1 + 0.42 * bright), DARK[2] * (1 + 0.05 * bright));
    hair.uniforms.colour.value.set(HAIR[0] * (1 + 0.75 * bright), HAIR[1] * (1 + 0.4 * bright), HAIR[2]);
    rings.forEach(({ sprite, age, strength }) => {
      sprite.visible = on && age > 0 && age < RING;
      if (!sprite.visible) return;
      const far = 1 - (1 - age / RING) ** 2.1;
      sprite.position.set(beside, middle, deep + 0.001);
      sprite.scale.setScalar(mix(0.05, 0.31, far) * s);
      sprite.material.opacity = strength * hush * smooth(0, 0.35, age) * (1 - smooth(RING * 0.35, RING, age));
    });
  };
  show();

  return {
    group,
    size: [0.126 * s, spec.size[1], 0.078 * s],
    get view() {
      const { x, y } = group.position;
      return alone ? undefined : { x, y: y + middle * 0.92, z: 0, d: 0.56, yaw: 0, pitch: 0.05 };
    },
    play: () => {
      if (t >= 0 && t < 1.6) return;
      if (t < 0) hush = 1;
      strike();
    },
    stop: () => {
      if (t >= 0) ending = true;
    },
    step: (dt) => {
      if (t < 0) return false;
      t += dt;
      if (ending) hush = Math.max(0, hush - dt * 1.3);
      else hush = Math.min(1, hush + dt * 3);
      const wanted = ending ? 0 : smooth(-0.2, 2.3, t) * (1 - smooth(FADES, END - 0.35, t));
      bright += (wanted - bright) * (1 - Math.exp(-dt * (ending ? 4.5 : 3.4)));
      rings.forEach((r) => (r.age += dt));
      const flying = petals.step(dt, (bit) => {
        const [wait, phase, a] = bit.own;
        const late = bit.age - wait;
        const live = bit.life - wait;
        if (late < 0) return true;
        if (hush <= 0) return false;
        bit.go.set((Math.sin(a) * 0.006 + 0.011 * Math.sin(late * 1.5 + phase)) * s, 0.034 * smooth(0, 0.9, late) * s, 0.004 * Math.cos(late * 1.1 + phase) * s);
        bit.turn.z += Math.cos(late * 1.5 + phase) * 0.45 * dt;
        bit.turn.x += Math.sin(late * 1.2 + phase) * 0.5 * dt;
        bit.turn.y += 0.4 * Math.cos(late * 0.9 + phase) * dt; // to and fro: edge-on it would be a splinter
        const light = smooth(0, 0.9, late) * (1 - smooth(live * 0.5, live, late)) * hush;
        petals.mesh.setColorAt(bit.n, tint.copy(warm).multiplyScalar(light));
        petals.mesh.instanceColor!.needsUpdate = true;
        return true;
      });
      const spreading = rings.some((r) => r.age < RING) && hush > 0;
      if ((t > END || ending) && !flying && !spreading && bright < 0.004) rest();
      else show();
      return t >= 0;
    },
  };
}

/** First light: gold in the middle, rose further out, and then nothing. */
function morning(pen: CanvasRenderingContext2D) {
  const light = pen.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, colour, strength] of [[0, '255,206,120', 1], [0.2, '255,178,84', 0.86], [0.4, '255,142,58', 0.5], [0.6, '250,108,52', 0.21], [0.8, '226,84,56', 0.055], [1, '210,70,60', 0]] as const) light.addColorStop(at, `rgba(${colour},${strength})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, 256, 256);
}

/** A thin line of light with a soft trail on its inside. */
function ring(pen: CanvasRenderingContext2D) {
  const light = pen.createRadialGradient(256, 256, 150, 256, 256, 254);
  for (const [at, strength] of [[0, 0], [0.5, 0.05], [0.78, 0.2], [0.885, 0.5], [0.91, 1], [0.93, 0.85], [0.955, 0.22], [1, 0]] as const) light.addColorStop(at, `rgba(255,184,92,${strength})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, 512, 512);
}

/** The petal of a lotus, drawn with light: brightest along its edge and at its tip. */
function petal(pen: CanvasRenderingContext2D) {
  const outline = () => {
    pen.beginPath();
    pen.moveTo(48, 6);
    pen.bezierCurveTo(74, 40, 92, 84, 74, 124);
    pen.bezierCurveTo(66, 142, 56, 150, 48, 154);
    pen.bezierCurveTo(40, 150, 30, 142, 22, 124);
    pen.bezierCurveTo(4, 84, 22, 40, 48, 6);
    pen.closePath();
  };
  outline();
  pen.save();
  pen.clip();
  const body = pen.createLinearGradient(0, 0, 0, 160);
  body.addColorStop(0, 'rgba(255,240,214,0.85)');
  body.addColorStop(0.4, 'rgba(255,206,150,0.34)');
  body.addColorStop(1, 'rgba(255,170,120,0.1)');
  pen.fillStyle = body;
  pen.fillRect(0, 0, 96, 160);
  pen.filter = 'blur(3px)';
  outline();
  pen.strokeStyle = 'rgba(255,236,200,0.9)';
  pen.lineWidth = 5;
  pen.stroke();
  pen.restore();
  pen.strokeStyle = 'rgba(255,238,208,0.22)';
  pen.lineWidth = 1;
  for (const x of [-16, -8, 0, 8, 16]) {
    pen.beginPath();
    pen.moveTo(48 + x * 0.3, 148);
    pen.quadraticCurveTo(48 + x * 1.5, 84, 48 + x * 0.25, 22);
    pen.stroke();
  }
}

/** Light from behind that runs along his outline and over his shoulders. */
const rim = (kit: Kit) =>
  kit.keep(
    new ShaderMaterial({
      uniforms: { strength: { value: 0 } },
      vertexShader: /* glsl */ `
attribute vec4 color;
varying vec3 vNormal, vWorld;
varying float vOpen;
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = mat3(m) * normal;
  vOpen = color.a;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: /* glsl */ `
uniform float strength;
varying vec3 vNormal, vWorld;
varying float vOpen;
void main() {
  vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld);
  float side = 1.0 - max(dot(n, v), 0.0);
  float edge = pow(side, 3.6) * 1.35 + pow(side, 1.7) * max(n.y, 0.0) * 0.22;
  gl_FragColor = vec4(vec3(1.0, 0.66, 0.32) * edge * strength * (0.25 + 0.75 * vOpen), 1.0);
  #include <colorspace_fragment>
}`,
      ...LIGHT,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
