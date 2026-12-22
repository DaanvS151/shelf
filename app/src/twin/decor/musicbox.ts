/** The dark wooden box behind the chess pieces. There is a music box in it. */
import { AdditiveBlending, Color, CustomBlending, Group, Mesh, MeshBasicMaterial, OneFactor, PlaneGeometry, SrcAlphaFactor, Vector3, ZeroFactor } from 'three';
import { fittings, lining, polished, velvet, walnut, wood, type Sizes } from './musicbox/cabinet';
import { movement } from './musicbox/movement';
import { beatAt, LAST, NOTES, pitch, speedAt, timeOf } from './musicbox/score';
import { chance, clamp, mix, smooth, Swarm, type Angle, type Kit, type Ornament, type Spec } from './kit';

/** Seconds after the tap. */
const FIRST = 1.5; // the first note
const CLOSE = FIRST + timeOf(LAST) + 1.15; // the lid goes down again
const FALL = 0.95; // and takes this long
const OPENED = 1.78; // a little more than upright
const AHEAD = 0.1; // sounds are ordered this much before they are due

export default function musicbox(spec: Spec, kit: Kit): Ornament {
  const { alone } = kit.where;
  const h = spec.size[1];
  // A book leans over its right end on the shelf: there it is a little shorter, so the lid can pass.
  const short = alone ? 0 : 0.027;
  const w = spec.size[0] - short;
  const lid = 0.24 * h;
  const sizes: Sizes = { w, d: Math.min(0.125, spec.deepest), lid, rim: h - lid, low: alone ? 0 : -0.03 };
  const { d, rim } = sizes;
  const floor = rim - 0.0235;

  const group = new Group();
  const box = new Group();
  const cover = new Group(); // turns on its hinges
  cover.position.set(0, rim, -d / 2);
  const inner = new Group(); // only there while it is open
  const under = new Group(); // the inside of the lid
  const [timber, brass, cloth] = [kit.surface({ map: walnut(kit, sizes), rough: 0.3 }), polished(kit, 0.28), velvet(kit)];
  const [shell, metal, soft] = [wood(sizes), fittings(sizes), lining(sizes, floor)];
  const works = movement(kit, floor, rim - 0.0015);
  inner.add(kit.mesh(soft.box, cloth), works.group);
  under.position.z = d / 2;
  under.add(kit.mesh(soft.cover, cloth));
  const leaves = kit.mesh(metal.moving, brass);
  const top = kit.mesh(shell.cover, timber);
  top.position.z = d / 2;
  cover.add(top, leaves, under);
  box.add(kit.mesh(shell.body, timber), kit.mesh(metal.fixed, brass), cover, inner);
  const shadow = kit.shadow(w * 1.05, d * 1.1);
  shadow.position.y += sizes.low;
  box.position.x = shadow.position.x = -short / 2;
  group.add(shadow, box);

  // The light inside: on the lid, in the air, and a point of it for every note that sounded.
  const dot = kit.drawn(32, 32, (pen) => {
    const fall = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
    fall.addColorStop(0, 'rgba(255,255,255,1)');
    fall.addColorStop(0.22, 'rgba(255,255,255,0.75)');
    fall.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    fall.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = fall;
    pen.fillRect(0, 0, 32, 32);
  });
  const shine = (colour: string) => kit.keep(new MeshBasicMaterial({ map: dot, color: new Color(colour), blending: AdditiveBlending, transparent: true, depthWrite: false }));
  const pool = new Mesh(kit.keep(new PlaneGeometry(w * 0.96, d * 0.98).rotateX(Math.PI / 2)), shine('#ff9d4a'));
  pool.position.set(0, lid - 0.0125, -d * 0.12);
  const points = new Swarm(kit.keep(new PlaneGeometry(1, 1).rotateX(Math.PI / 2)), shine('#ffffff'), 40, true);
  points.mesh.position.set(0, lid - 0.013, -d / 2);
  under.add(pool, points.mesh);
  const haze = kit.halo('#ffae5e', w * 1.15);
  haze.position.set(0, rim + 0.012, -0.03);
  haze.material.setValues({ blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }); // light only: the page shows through
  inner.add(haze);
  const seam = kit.halo('#ffb060', w * 1.5); // for who wants no movement: the box stays closed and glows
  seam.position.set(0, rim, d / 2 + 0.01);
  seam.scale.y = h * 0.9;
  seam.visible = false;
  box.add(seam);

  const view: Angle = { x: 0, y: 0, z: 0, d: 0.5, yaw: alone ? 0.34 : 0.1, pitch: 0.36 };
  const at = new Vector3();
  const warm = new Color();
  let t = -1;
  let next = 0;
  let close = CLOSE;
  let fall = FALL;
  let landed = false;
  let swaying = false;

  const sway = (strength: number, beat: number) => {
    if (!swaying && !strength) return;
    swaying = strength > 0;
    kit.books?.sway(at.x, at.y + h / 2, strength, beat);
  };
  /** How far the lid is up. */
  const raised = () => {
    const down = (t - close) / fall;
    if (down >= 1) return 0.011 * Math.abs(Math.sin((down - 1) * 14)) * Math.exp(-(down - 1) * 16);
    const up = smooth(0.12, 1.12, t) + (t > 1 ? 0.03 * Math.exp(-5 * (t - 1)) * Math.sin(13 * (t - 1)) : 0);
    return up * (1 - clamp(down) ** 2.3);
  };
  const place = (open: number) => {
    cover.rotation.x = -OPENED * open;
    // On its own page the picture makes room for the lid.
    box.position.y = alone ? mix(-0.052, -0.1, smooth(0, 1, open)) : 0;
    shadow.position.y = 0.0008 + sizes.low + box.position.y;
  };
  const rest = () => {
    [t, next, close, fall, landed] = [-1, 0, CLOSE, FALL, false];
    inner.visible = under.visible = leaves.visible = seam.visible = false;
    place(0);
  };
  rest();

  /** The pins set the teeth free: each note at its own moment. */
  const sing = (tune: number) => {
    while (next < NOTES.length && timeOf(NOTES[next].beat) < tune + AHEAD) {
      const { tooth, beat, loud } = NOTES[next++];
      kit.sound.pluck(pitch(tooth), { loud, decay: mix(1.9, 1.1, tooth / 21), wait: Math.max(0, timeOf(beat) - tune) });
      if (!kit.calm) points.add({ at: new Vector3((tooth - 10.5) * 0.004 * 1.55, 0, 0.012), life: 5.2, size: loud > 0.1 ? 0.0098 : 0.0066, own: [-Math.max(0, timeOf(beat) - tune), chance(next)] });
    }
  };

  return {
    group,
    // On the shelf the chess pieces stand before it: it keeps some space for them.
    size: [spec.size[0], h, alone ? d : d + 0.076],
    view,
    play() {
      if (t >= 0) return;
      t = 0;
      group.getWorldPosition(at);
      if (!alone) [view.x, view.y, view.z] = [at.x, at.y + h * 0.9, at.z - 0.02];
      if (!kit.calm) inner.visible = under.visible = leaves.visible = true;
      kit.sound.knock(1250, { loud: 0.05, wait: 0.1 });
    },
    stop() {
      if (t < 0 || t > close) return;
      [close, fall] = [t, 0.65];
    },
    step(dt, seen) {
      if (t < 0) return false;
      t += dt;
      const tune = t - FIRST;
      const going = t < close;
      const beat = beatAt(tune);
      if (going) sing(tune);
      const there = going ? 1 : 1 - clamp((t - close) / fall);

      if (kit.calm) {
        const near = NOTES.reduce((most, n) => (n.beat <= beat && n.loud > 0.1 ? Math.max(most, Math.exp(-(tune - timeOf(n.beat)) * 2.4)) : most), 0);
        seam.visible = true;
        seam.material.opacity = (0.16 * smooth(0, 1.4, t) + 0.3 * near) * there;
        if (t < close + fall) return true;
        rest();
        return false;
      }

      const open = raised();
      place(open);
      if (going) works.show(beat, tune, dt, speedAt(tune));
      const warmth = smooth(0.1, 0.9, open);
      works.light(warmth * (1 + 0.9 * seen.evening));
      cloth.uniforms.glow.value.set(0.21, 0.022, 0.013).multiplyScalar(warmth);
      const flicker = 1 + 0.05 * Math.sin(t * 5.1) + 0.03 * Math.sin(t * 11.3);
      const haziness = 0.26 * mix(0.45, 1, seen.evening); // by day it would only make the velvet pale
      pool.material.opacity = 0.13 * warmth * flicker;
      haze.material.opacity = haziness * warmth * flicker;
      points.step(dt, (bit) => {
        bit.own[0] += dt; // born together with its sound
        const age = bit.own[0];
        bit.go.z = age > 0 ? 0.021 * mix(0.15, 1, speedAt(tune)) : 0;
        const light = age > 0 ? (0.42 + 1.1 * Math.exp(-age * 5)) * (1 - smooth(3, 4.8, age)) * warmth * (0.85 + 0.15 * Math.sin(age * 7 + bit.own[1] * 9)) : 0;
        points.mesh.setColorAt(bit.n, warm.setRGB(1.15, 0.72, 0.26).multiplyScalar(light));
      });
      points.mesh.instanceColor!.needsUpdate = true;
      sway(0.05 * smooth(-1, 5, beat) * (1 - smooth(17.5, LAST - 0.4, beat)) * there ** 2, (beat + 1) / 3);

      if (!landed && t > close + fall) {
        landed = true;
        kit.sound.knock(290, { loud: 0.17 });
        kit.sound.thud(120, { loud: 0.07 });
      }
      if (t < close + fall + 0.4) return true;
      sway(0, 0);
      points.bits.forEach((bit) => (bit.life = 0));
      points.step(0);
      rest();
      return false;
    },
  };
}
