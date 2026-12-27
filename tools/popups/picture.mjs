/**
 * Draws an opening as the app draws it on a phone 384 wide, and measures what one sees of everybody and everything in it.
 * A second pass gives each paper part a colour of its own; drawn alone and drawn with the rest, it tells how much of it is hidden.
 */
import { createCanvas } from '@napi-rs/canvas';
import { screen } from './screen.mjs';
const { compose, Stage, thingOf, personOf, MeshBasicMaterial, DoubleSide, CustomBlending, MaxEquation, OneFactor, Color } = await import('./app.gen.mjs');
const RATIO = 1.5;
const HEAD = 56; // the bar with the buttons
const FOOT = 230; // the words and the page buttons, for a text of 160 letters

const s = screen(RATIO);
const { gl, w } = s;
/** Which four parts are drawn each by itself. */
const four = { value: [-1, -1, -1, -1] };
/** The paper of this opening, each part in its own colour; or `alone`: four parts at once as if the rest weren't there, one in each channel. */
function named(material, alone = false) {
  const flat = new MeshBasicMaterial({ map: material.map, side: DoubleSide }); // no lamps to work out: far quicker
  if (alone) Object.assign(flat, { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, depthTest: false, depthWrite: false, transparent: true });
  flat.onBeforeCompile = (shader, r) => {
    material.onBeforeCompile(shader, r);
    shader.uniforms.uFour = four;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vPart;').replace('vec3 transformed = moved(position);', 'vec3 transformed = moved(position); vPart = aSpot.z;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;\nuniform float uFour[4];')
      .replace('#include <dithering_fragment>', alone ? 'vec4 mine = vec4(abs(vPart - uFour[0]) < 0.4, abs(vPart - uFour[1]) < 0.4, abs(vPart - uFour[2]) < 0.4, abs(vPart - uFour[3]) < 0.4); if (mine == vec4(0.0)) discard; gl_FragColor = mine;' : 'gl_FragColor = vec4(floor(vPart + 1.5) * 4.0 / 255.0, 0.0, 1.0, 1.0);');
  };
  flat.customProgramCacheKey = () => (alone ? 'paper, four parts' : 'paper by part');
  return flat;
}
/** Only as much of the screen as the book can reach: below it lies the table, and above it the dark. */
const LOW = Math.round((s.H - 480) * RATIO);
const h = Math.round(400 * RATIO);
const read = () => {
  const p = new Uint8Array(w * h * 4);
  gl.readPixels(0, LOW, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
  return p;
};
/** How many pixels each part has, and where. Row 0 is the lowest. */
function census(p) {
  const all = new Map();
  const whole = new Uint32Array(p.buffer);
  for (let y = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, o++) {
      const v = whole[o];
      if ((v & 0xffff00) !== 0xff0000 || !(v & 255) || v & 3) continue;
      const k = (v & 255) / 4 - 1;
      let c = all.get(k);
      if (!c) all.set(k, (c = { n: 0, x0: w, x1: 0, y0: h, y1: 0 }));
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
    }
  return all;
}
/** The same of one part that was drawn by itself in this channel. */
function alone1(p, ch) {
  const c = { n: 0, x0: w, x1: 0, y0: h, y1: 0 };
  for (let y = 0, i = ch; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      if (p[i] < 128) continue;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
    }
  return c.n ? c : undefined;
}
const lin = (v) => (v <= 10.31475 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const light = (p, i) => {
  const y = 0.2126 * lin(p[i]) + 0.7152 * lin(p[i + 1]) + 0.0722 * lin(p[i + 2]);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
};
/** Of the edge of a part, how much stands out from what is behind it: another lightness, or another colour. */
function standsOut(ids, colours, part) {
  const id = (part + 1) * 4;
  let [edge, clear] = [0, 0];
  const D = 4;
  const is = (i) => ids[i] === id && ids[i + 2] === 255 && !ids[i + 1];
  for (let y = D; y < h - D; y += 3)
    for (let x = D; x < w - D; x += 2) {
      const i = (y * w + x) * 4;
      if (!is(i)) continue;
      for (const [dx, dy] of [[D, 0], [-D, 0], [0, D]]) {
        const o = ((y + dy) * w + x + dx) * 4;
        if (is(o)) continue;
        edge++;
        const far = Math.abs(light(colours, i) - light(colours, o)) + 0.35 * (Math.abs(colours[i] - colours[o]) + Math.abs(colours[i + 1] - colours[o + 1]) + Math.abs(colours[i + 2] - colours[o + 2])) / 3;
        if (far > 9) clear++;
        break;
      }
    }
  return edge ? clear / edge : 0;
}
function meanLight(ids, colours, part) {
  const id = (part + 1) * 4;
  let [n, sum] = [0, 0];
  for (let i = 0; i < ids.length; i += 4 * 5) if (ids[i] === id && ids[i + 2] === 255) (n++, (sum += light(colours, i)));
  return n ? sum / n : 0;
}

const nr = (part) => Number(/\d+$/.exec(part)?.[0]);
/** Which part on the stage is which one that was asked for. */
function matched(opening, parts) {
  const free = parts.map((p, k) => ({ p, k })).filter(({ p }) => p);
  const take = (name, what) => {
    const n = free.filter(({ p }) => p.replace(/\d+$/, '') === name && /\d$/.test(p)).sort((a, b) => nr(a.p) - nr(b.p))[0];
    if (n) free.splice(free.indexOf(n), 1);
    return { ...what, part: n?.k };
  };
  return [
    ...(opening.people ?? []).map((p, n) => take(personOf(p.what), { kind: 'person', n, name: p.who ?? p.what, far: !!p.far })),
    ...(opening.things ?? []).map((t, n) => take(thingOf(t.what), { kind: 'thing', n, name: t.what, far: !!t.far })),
  ];
}

export async function draw(id, openings, { tall = 1.48, cloth = '#5b2430', spoil, other = true, only: some } = {}) {
  const stage = new Stage(s.canvas, { tall, cloth }, {}, true);
  stage.resize(s.W, s.H, RATIO, HEAD, FOOT);
  stage.renderer.setScissor(0, s.H - 480, s.W, 400);
  stage.renderer.setScissorTest(true); // the rest of the screen is table, and takes time to draw
  const flip = (o) => ({ ...o, time: o.time === 'night' ? 'day' : 'night' });
  const make = (o, n) => {
    const scene = compose(o, `${id}${n}`);
    return spoil ? spoil(scene, n) || scene : scene;
  };
  const lights = other ? [openings, openings.map(flip)] : [openings];
  const out = openings.map(() => ({}));
  for (const [k, set] of lights.entries()) {
    stage.spreads.length = 0;
    for (const [n, o] of set.entries()) stage.spreads[n] = stage.spread(make(o, n), n);
    for (let n = 0; n < set.length; n++) {
      if (some && !some.includes(n)) continue;
      Object.assign(stage, { at: n + 1, goal: n + 1 });
      stage.step(0.001);
      stage.renderer.shadowMap.autoUpdate = true;
      stage.draw();
      const colours = read();
      const picture = s.shot();
      const spread = stage.spreads[n];
      const was = spread.sheet.material;
      spread.named ??= named(was);
      spread.sheet.material = spread.named;
      const rest = [...stage.world.children, ...spread.all.children].filter((o) => o !== spread.all && o !== spread.sheet && o.visible && (o.isMesh || o.isGroup || o.isPoints));
      for (const o of rest) o.visible = false;
      stage.renderer.shadowMap.autoUpdate = false;
      stage.draw();
      const ids = read();
      const together = census(ids);
      const parts = matched(set[n], spread.parts);
      const [asked, by] = [parts.filter((q) => q.part !== undefined), new Map()];
      if (!k) {
        spread.sheet.material = spread.lone ??= named(was, true);
        const dark = stage.world.background;
        stage.world.background = null;
        for (let a = 0; a < asked.length; a += 4) {
          const those = asked.slice(a, a + 4);
          four.value = [0, 1, 2, 3].map((c) => those[c]?.part ?? -1);
          stage.renderer.setClearColor(0, 0);
          stage.draw();
          const p = read();
          those.forEach((q, ch) => by.set(q.part, [p, ch]));
        }
        stage.world.background = dark;
      }
      const seen = parts.map((q) => {
        if (q.part === undefined) return { ...q, drawn: false };
        const now = together.get(q.part);
        const back = { stands: standsOut(ids, colours, q.part), light: meanLight(ids, colours, q.part) };
        if (k) return { ...q, drawn: true, ...back };
        const [p, ch] = by.get(q.part);
        const alone = alone1(p, ch);
        if (!alone) return { ...q, drawn: false };
        // The head is the highest fifth of somebody.
        let [head, there] = [0, 0];
        if (q.kind === 'person') {
          const from = alone.y1 - (alone.y1 - alone.y0) * 0.2;
          for (let y = Math.ceil(from); y <= alone.y1; y++) for (let x = alone.x0; x <= alone.x1; x++) { const i = (y * w + x) * 4; if (p[i + ch] > 127) (head++, ids[i] === (q.part + 1) * 4 && !ids[i + 1] && ids[i + 2] === 255 && there++); }
        }
        return { ...q, drawn: true, shown: (now?.n ?? 0) / alone.n, face: q.kind === 'person' && head ? there / head : undefined, high: (alone.y1 - alone.y0 + 1) / RATIO, wide: (alone.x1 - alone.x0 + 1) / RATIO, share: (now?.n ?? 0) / (w * w), off: alone.x0 <= 1 || alone.x1 >= w - 2, box: [alone.x0, s.h - LOW - alone.y1, alone.x1, s.h - LOW - alone.y0].map((v) => Math.round(v / RATIO)), ...back };
      });
      spread.sheet.material = was;
      for (const o of rest) o.visible = true;
      out[n][k ? 'relit' : 'as'] = { picture, seen, calls: undefined };
    }
    for (const sp of stage.spreads) { stage.world.remove(sp.all); sp.kept.forEach((x) => x.dispose()); sp.named?.dispose(); sp.lone?.dispose(); }
  }
  stage.kept.forEach((x) => x.dispose());
  stage.key.shadow.dispose();
  stage.renderer.dispose();
  return out;
}
/** Where the book stands on the screen; the rest is table. */
export const CROP = { x: 0, y: 84, w: 384, h: 360 };
export function sheetOf(pictures, wide = 520) {
  const high = Math.round((CROP.h / CROP.w) * wide);
  const c = createCanvas(pictures.length * wide + (pictures.length - 1) * 8, high);
  const x = c.getContext('2d');
  pictures.forEach((p, n) => x.drawImage(p, CROP.x * RATIO, CROP.y * RATIO, CROP.w * RATIO, CROP.h * RATIO, n * (wide + 8), 0, wide, high));
  return c;
}
