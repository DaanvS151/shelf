/** Looking and moving, in the rooms as they are: nothing here knows them by name. */
import { describe, expect, it } from 'vitest';
import type { Point } from '../data/types';
import { covered, fit, type Frame } from '../lib/view';
import { Body, clearOf, leaned, PACE, path, round, soft, walked } from './body';
import {
  along, aside, atShelf, bare, between, clamp, doorstep, EYE, eyeAt, firstView, framedView, GLANCE, heightOf, KEYS, middle, MOST, onCase, project, rayAt, reach, rightmost, roofAt, seenFrom, shelfPose, SHELVES, SPINES, smooth, squareOn, standBefore, turnLimits,
  walled, wayRound, type Lens, type Place, type Pose, type Sight, type Three,
} from './place';
import { placeFrom } from './plan';
import type { RoomFile } from './room';

const files = import.meta.glob<RoomFile>('../../public/rooms/*/room.json', { eager: true, import: 'default' });
const [house] = Object.values(
  import.meta.glob<{
    units: { width_mm: number; height_mm: number; depth_mm: number; outline: Point[]; appearance: { scene: string }; calibration: { scale: number }; compartments: { label: string; polygon: Point[] }[] }[];
  }>('../../../datasets/house/house.json', { eager: true, import: 'default' }),
);
const rooms = Object.entries(files).flatMap(([path, file]) => {
    const name = path.split('/').at(-2)!;
    const known = house?.units.find((u) => u.appearance.scene === name);
    if (!known) return [];
    const by = known.calibration.scale;
    const mm = (points: Point[]) => points.map(([x, y]): Point => [x * by, y * by]);
    const unit = { width: known.width_mm * by, height: known.height_mm * by, depth: known.depth_mm * by, outline: mm(known.outline) };
    const place = placeFrom(file, (kind) => file.boxes?.[kind], unit);
    const shelves = known.compartments.map(({ label, polygon }) => {
      const [xs, ys] = [mm(polygon).map((p) => p[0] / 1000), mm(polygon).map((p) => (unit.height - p[1]) / 1000)];
      return { label, left: Math.min(...xs), right: Math.max(...xs), floor: Math.min(...ys), tallest: Math.max(...ys) };
    });
    return [{ name, place, shelves }];
});

const phone: Lens = { width: 412, height: 798, top: 108, bottom: 100, right: 0, aim: 611.4 };
const laptop: Lens = { width: 1348, height: 900, top: 108, bottom: 100, right: 0, aim: 1236 };
/** As stage.ts chooses it for a shelf. */
const distance = (s: { left: number; right: number }, lens = phone) => Math.min(2, Math.max(0.72, Math.min((Math.min(s.right - s.left, 0.95) * 1.06 * lens.aim) / lens.width, lens.aim / 620))) * 0.99;

const bodyIn = (place: Place, lens = phone) => {
  const body = new Body();
  Object.assign(body, { place, now: lens, then: lens });
  body.home('first', true);
  return body;
};
const run = (body: Body, seconds = 3, each: (p: Pose) => void = () => {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    const moves = body.step(1 / 60);
    each(body.eye);
    if (!moves) break;
  }
  return body;
};
/** A drag as a thumb makes it, a picture every 16 ms. Gives how far the point came to lie from the finger at most, once that had it. */
const drag = (body: Body, [x0, y0]: number[], [x1, y1]: number[], still = true) => {
  body.touch();
  const n = 20;
  body.grab(x0, y0, 0);
  const d = rayAt(body.view, body.now, x0, y0);
  const t = body.state === 'shelf' ? (-SPINES - body.view.z) / d[2] : reach(body.place!, body.view, d);
  const held: Three = [body.view.x + d[0] * t, body.view.y + d[1] * t, body.view.z + d[2] * t];
  for (let i = 1; i <= n; i++) {
    body.drag(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, i * 16);
    body.step(1 / 60);
  }
  if (still) for (let i = 0; i < 20; i++) body.step(1 / 60);
  const [px, py] = project(body.view, body.now, held);
  body.drop(n * 16 + (still ? 330 : 8));
  return Math.hypot(px - x1, py - y1);
};
const inside = (place: Place, p: Pose) => {
  const { x, y, z } = p;
  const free = x > place.left + 0.1 && x < place.right - 0.1 && z > 0.3 && z < place.back - 0.05 && y > 0.15 && y < roofAt(place, x) - 0.1;
  if (!free || walled(place, [x, y, z], [x, y, z + 1e-4], 0.01)) expect(p).toBe('in the room');
};
let seed = 7;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it('there are rooms to try it in', () => expect(rooms.length).toBeGreaterThan(1));

describe.each(rooms)('in $name', ({ place, shelves }) => {
  const corners = place.outline.map(([x, y]): Three => [x, y, 0]);

  it.each([['a phone', phone], ['a small phone', { ...phone, width: 360, height: 678, aim: 534 }], ['a laptop', laptop]])('both whole views show the whole bookcase, on %s', (_, lens) => {
    const cut = (lens.width > lens.height ? place.wide : place.first)?.cut; // a small room says so itself
    for (const p of [...(cut ? [] : [firstView(place, lens)]), squareOn(place, lens)]) {
      inside(place, p);
      for (const c of corners) {
        const [x, y] = project(p, lens, c);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(lens.width);
        expect(y).toBeGreaterThan(lens.top);
        expect(y).toBeLessThan(lens.height - lens.bottom);
      }
      for (const c of corners) expect(walled(place, [p.x, p.y, p.z], [clamp(c[0], 0.02, place.width - 0.02), c[1], 0.02])).toBe(false);
      expect(p.pitch).toBe(0); // so what is upright stays upright
    }
  });

  it('you come in from one side, with a wall running away from you, and nothing hides the books', () => {
    const p = firstView(place, phone);
    expect(Math.abs(p.yaw)).toBeGreaterThan(0.1);
    const xs = corners.map((c) => project(p, phone, c)[0]);
    expect((Math.max(...xs) - Math.min(...xs)) / phone.width).toBeGreaterThan(0.62);
    const eye: Three = [p.x, p.y, p.z];
    const known = new Set(shelves.filter((s) => s.floor < 0.9).map((s) => s.label));
    for (const s of shelves.filter(({ label }) => !known.has(label))) expect([s.label, ...between(place, eye, [(s.left + s.right) / 2, (s.floor + s.tallest) / 2, 0])]).toEqual([s.label]);
  });

  it('without a word in its description a good spot is found', () => {
    const at = doorstep({ ...place, first: undefined })!;
    expect(at).toBeDefined();
    for (const c of corners) expect(walled(place, [at.x, EYE, at.z], c)).toBe(false);
  });

  it('a thing on the spot where you come in puts you beside it', () => {
    const [x, , z] = place.first!.eye;
    const chest = { group: 'chest', half: [0.2, 0.4, 0.2] as Three, to: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -0.4, -z, 1] };
    const at = doorstep({ ...place, blocks: [...place.blocks, chest] })!;
    expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(0.3);
  });

  it('a table is seen from as far off as it takes to have all of it clear of the panels', () => {
    const [x, y, z] = [(place.left + place.right) / 2, 0.55, 0.8];
    const shows = [-0.25, 0.25].flatMap((a) => [-0.25, 0.25].map((b): Three => [x + a, y, z + b]));
    const best = { x, y, z, d: 0.7, yaw: 0, pitch: 1.06, shows };
    const near = clearOf(place, phone, best);
    const far = clearOf(place, { ...phone, bottom: phone.bottom + 300 }, best);
    expect(near.d).toBeGreaterThan(best.d);
    expect(far.d).toBeGreaterThan(near.d);
    for (const p of shows) {
      const [px, py] = project(round(place, phone, near), phone, p);
      expect(px).toBeGreaterThan(0);
      expect(px).toBeLessThan(phone.width);
      expect(py).toBeGreaterThan(phone.top);
      expect(py).toBeLessThan(phone.height - phone.bottom);
    }
    expect(clearOf(place, phone, { ...best, shows: undefined }).d).toBe(best.d);
  });

  it('every shelf is reached from both whole views, close enough and straight, without going through anything', () => {
    for (const from of ['first', 'square'] as const)
      for (const s of shelves) {
        const body = bodyIn(place);
        body.home(from, true);
        const z = distance(s);
        body.toShelf((s.left + s.right) / 2, (s.floor + s.tallest) / 2, z);
        const away = aside(place, phone, body.goal);
        let t = 0;
        let nearly = 0;
        run(body, 3, (p) => {
          t += 1 / 60;
          inside(place, p);
          for (const id of between(place, [p.x, p.y, p.z], [p.x, p.y, p.z], 0.02)) expect([s.label, id, away.has(id)]).toEqual([s.label, id, true]);
          if (!nearly && Math.hypot(p.x - body.goal.x, p.z - body.goal.z) < 0.1 * Math.hypot(body.goal.x - 1, body.goal.z - 4)) nearly = t;
        });
        expect(nearly).toBeLessThan(0.47);
        const p = body.view;
        expect(atShelf(place, phone, p)).toBe(true);
        expect(phone.aim / p.z).toBeGreaterThan(619);
        expect(Math.abs(p.rise)).toBeLessThanOrEqual(0.1401);
        const [x, y] = project(p, phone, [(s.left + s.right) / 2, (s.floor + s.tallest) / 2, 0]);
        expect(x > 0 && x < phone.width && y > phone.top && y < phone.height - phone.bottom).toBe(true);
        // Whatever stood before it has stepped aside.
        for (const dx of [-0.2, 0, 0.2]) for (const id of between(place, [p.x, p.y, p.z], [p.x + dx, heightOf(p), 0])) expect(away.has(id)).toBe(true);
        expect(body.at).toBe('away');
        body.home();
        expect(run(body).at).toBe(from);
      }
  });

  it('what you touch stays under your finger, in the room and at a shelf', () => {
    for (const [from, to] of [[[300, 450], [100, 470]], [[120, 300], [320, 420]], [[206, 500], [206, 380]]]) {
      const body = bodyIn(place);
      expect(body.state).toBe('room');
      // Unless what isn't for show would come into the picture: then you turn no further.
      const apart = drag(body, from, to);
      if (body.goal.yaw < rightmost(place, phone, body.goal) - 0.03) expect(apart).toBeLessThan(2.5);
      body.home('first', true);
      body.toShelf(place.width / 2, 1.2, 0.95);
      run(body);
      expect(body.state).toBe('shelf');
      expect(drag(body, from, [from[0] + (to[0] - from[0]) / 4, from[1] + (to[1] - from[1]) / 4])).toBeLessThan(1);
      expect(body.goal.yaw).toBe(0); // and it never turns there
    }
  });

  it('what a finger touched before it was clear that it drags comes along softly', () => {
    for (const close of [false, true]) {
      const body = bodyIn(place);
      if (close) body.toShelf(place.width / 2, 1.2, 0.95), run(body);
      const d = rayAt(body.view, phone, 206, 400);
      const at = along(body.view, d, close ? -body.view.z / d[2] : reach(place, body.view, d));
      const x = () => project(body.view, phone, at)[0];
      body.touch();
      body.grab(206, 400, 0, 218, 400, 90);
      for (let n = 0, was = x(); n < 30; n++) {
        body.step(1 / 60);
        expect(x() - was).toBeLessThan(2.5); // pixels in a picture
        expect(x() - was).toBeGreaterThan(-0.1);
        was = x();
      }
      expect(Math.abs(x() - 218)).toBeLessThan(0.6);
    }
  });

  it('a flick that the phone tells about in one go still turns you', () => {
    const body = bodyIn(place);
    body.touch();
    body.grab(150, 400, 0, 230, 400, 40);
    body.drop(48);
    expect(run(body).view.yaw).toBeLessThan(firstView(place, phone).yaw - 0.13);
  });

  it('a finger begins without a jump, also on the way', () => {
    const body = bodyIn(place);
    body.toShelf(0.5, 0.6, 0.9);
    for (let n = 0; n < 14; n++) body.step(1 / 60);
    let before = body.view;
    const went = () => Math.hypot(...(['x', 'y', 'z'] as const).map((k) => body.view[k] - before[k]));
    body.step(1 / 60);
    const pace = went();
    before = body.view;
    body.touch();
    body.grab(200, 400, 0);
    body.drag(201, 400, 16);
    body.step(1 / 60);
    expect(went()).toBeLessThan(1.6 * pace);
    expect(went()).toBeGreaterThan(0.5 * pace);
  });

  it('flicks end softly, never at a bare wall right in front of you', () => {
    const body = bodyIn(place);
    for (const way of [1, -1]) {
      for (let n = 0; n < 14; n++) {
        drag(body, [206 - way * 100, 450], [206 + way * 100, 455], false);
        let last = body.view.yaw;
        run(body, 3, (p) => {
          expect(Math.abs(p.yaw - last) * 60).toBeLessThan(6); // a hand's own speed, at most
          last = p.yaw;
        });
      }
      const { x, z, yaw } = body.view;
      const [left, right] = turnLimits(place, phone, { x, z });
      expect(yaw).toBeGreaterThan(left - 0.1);
      expect(yaw).toBeLessThan(right + 0.1);
      expect(Math.abs(yaw)).toBeLessThanOrEqual(MOST + 0.01);
      expect(bare(place, body.view, phone)).toBe(false);
      if (Math.abs(yaw - firstView(place, phone).yaw) > 0.1) expect(body.at).toBe('away'); // so there is a way back
    }
    body.home();
    expect(run(body).at).toBe('first');
  });

  it('you never come to rest before a bare wall, however you turn; and you go on the way you were going', () => {
    for (const still of [false, true])
      for (const way of [1, -1])
        for (let far = 40; far <= 180; far += 20) {
          const body = bodyIn(place);
          for (let n = 0; n < 4; n++) {
            const was = body.view.yaw;
            drag(body, [206 - way * far, 450], [206 + way * far, 455], still);
            run(body);
            expect([still, way, far, n, bare(place, body.view, phone)]).toEqual([still, way, far, n, false]);
            expect((body.view.yaw - was) * -way).toBeGreaterThan(-0.09); // no more back than the little it gives past the end
          }
        }
  });

  it('who looked aside looks level again', () => {
    const body = bodyIn(place);
    drag(body, [100, 400], [300, 460], false);
    expect(run(body).view.pitch).toBeCloseTo(0, 3);
  });

  it('a swipe that the phone takes for itself moves nothing', () => {
    const body = bodyIn(place);
    const was = { ...body.goal };
    body.touch();
    body.grab(4, 400, 0, 20, 401, 40);
    for (let n = 1; n < 6; n++) body.drag(20 + n * 9, 401, 40 + n * 16), body.step(1 / 60);
    body.drop(130, true);
    run(body);
    for (const key of KEYS) expect(body.view[key]).toBeCloseTo(was[key], 3);
    expect(body.at).toBe('first');
  });

  it('what hangs high on a wall is in the middle of the picture too', () => {
    const high: Sight = { id: 'high', name: 'picture', at: [place.left, 2.1, 1.6], wide: 0.6, high: 0.6, yaw: -Math.PI / 2 };
    const to = standBefore(place, phone, high);
    if (!to) return;
    const [x, y] = project(to, phone, high.at);
    expect(Math.abs(x - phone.width / 2)).toBeLessThan(2);
    expect(Math.abs(y - (phone.height + phone.top - phone.bottom) / 2)).toBeLessThan(60);
  });

  it('a step aside is somewhere else: then there is a way back to the whole bookcase', () => {
    const body = bodyIn(place);
    expect(body.at).toBe('first');
    drag(body, [120, 450], [230, 450]);
    run(body);
    expect(body.at).toBe('away');
    body.home();
    expect(run(body).at).toBe('first');
  });

  it('two fingers bring you straight before a shelf, and back to the view you came from', () => {
    for (const from of ['first', 'square'] as const) {
      const body = bodyIn(place);
      body.home(from, true);
      const [x, y] = project(body.view, phone, [place.width * 0.3, 0.7, 0]);
      const d = rayAt(body.view, phone, x, y);
      const held: Three = [body.view.x - (d[0] * body.view.z) / d[2], body.view.y - (d[1] * body.view.z) / d[2], 0];
      body.touch();
      body.spread(x, y, 80);
      for (let apart = 80; apart <= 350; apart += 6) {
        body.squeeze(x, y, apart);
        run(body, 1);
        const [px, py] = project(body.view, phone, held);
        expect([from, apart, Math.hypot(px - x, py - y) < 10, px - x, py - y]).toEqual([from, apart, true, px - x, py - y]);
        inside(place, body.view);
      }
      body.release();
      run(body);
      expect(body.state).toBe('shelf');
      body.spread(206, 420, 330);
      for (let apart = 330; apart >= 60; apart -= 10) body.squeeze(206, 420, apart), run(body, 0.05);
      body.release();
      expect(run(body).at).toBe(from);
      for (const key of KEYS) expect(body.view[key]).toBeCloseTo((from === 'first' ? firstView : squareOn)(place, phone)[key], 3);
    }
  });

  it('you come to rest without a jolt, after a walk and after a glide', () => {
    const body = bodyIn(place);
    const far = (a: Pose, b: Pose) => Math.max(...(['x', 'y', 'z', 'yaw', 'pitch'] as const).map((k) => Math.abs(a[k] - b[k])));
    const [shelf] = shelves;
    const goes = [() => body.toShelf((shelf.left + shelf.right) / 2, (shelf.floor + shelf.tallest) / 2, 0.8), () => body.home('first'), () => void drag(body, [300, 400], [200, 400], false)];
    for (const go of goes) {
      go();
      const all: Pose[] = [];
      run(body, 5, (p) => void all.push({ ...p }));
      const steps = all.slice(1).map((p, n) => far(p, all[n]));
      for (const n of [1, 2, 3, 4]) expect(steps.at(-n)!).toBeLessThan(steps.at(-n - 1)! * 1.05 + 1e-5); // slower and slower, also at the very end
    }
  });

  it('wherever two fingers let go, you stand straight before the shelves or see all of it', () => {
    for (const from of ['first', 'square'] as const)
      for (let factor = 0.6; factor < 5; factor *= 1.07) {
        const body = bodyIn(place);
        body.home(from, true);
        body.touch();
        body.spread(170, 450, 100);
        for (let i = 1; i <= 10; i++) body.squeeze(170, 450, 100 * (1 + ((factor - 1) * i) / 10)), body.step(1 / 60);
        body.release();
        run(body);
        expect([factor, body.at !== 'away' || body.state === 'shelf']).toEqual([factor, true]);
        if (body.at === 'away') {
          expect([body.view.yaw, body.view.pitch]).toEqual([0, 0]);
          expect(body.view.z).toBeLessThan(SHELVES * squareOn(place, phone).z);
          // and a finger takes you along them, from any distance
          drag(body, [250, 400], [200, 420]);
          expect(body.goal.yaw).toBe(0);
        }
      }
  });

  it('two fingers on something else bring you there, or back', () => {
    const { x: ex, y: ey, z: ez } = firstView(place, phone);
    for (const sight of place.sights.filter((s) => standBefore(place, phone, s) && !walled(place, [ex, ey, ez], s.at))) {
      const to = standBefore(place, phone, sight)!;
      const body = bodyIn(place);
      body.look(sight.at, 1);
      run(body);
      const [x, y] = project(body.view, phone, sight.at);
      if (!(x > 20 && x < 392 && y > 120 && y < 680)) continue;
      const was = { ...body.view };
      if (Math.hypot(to.x - was.x, to.z - was.z) < 0.4) continue;
      for (const [far, there] of [[700, true], [104, false]] as const) {
        body.touch();
        body.spread(x, y, 100);
        for (let i = 1; i <= 20; i++) body.squeeze(x, y, 100 + ((far - 100) * i) / 20), body.step(1 / 60), inside(place, body.view);
        body.release();
        run(body);
        if (there) {
          expect([sight.id, body.view.x, body.view.z]).toEqual([sight.id, expect.closeTo(to.x, 2), expect.closeTo(to.z, 2)]);
          Object.assign(body, { goal: was });
          body['go'](was, PACE.room);
          run(body);
        } else expect(Math.hypot(body.view.x - was.x, body.view.z - was.z)).toBeLessThan(0.01);
      }
    }
  });

  it('a finger that comes down on the way to a shelf changes nothing about where you arrive', () => {
    for (let wait = 1; wait < 24; wait += 3) {
      const body = bodyIn(place);
      body.toShelf(0.5, 1.2, 0.95);
      const { goal } = body;
      for (let n = 0; n < wait; n++) body.step(1 / 60);
      drag(body, [250, 400], [220, 402]);
      run(body);
      expect(body.state).toBe('shelf');
      expect([body.view.yaw, body.view.pitch]).toEqual([expect.closeTo(0, 6), expect.closeTo(0, 6)]);
      expect(body.view.z).toBeCloseTo(goal.z, 2);
      expect(Math.abs(body.view.x - goal.x)).toBeLessThan(0.12);
    }
  });

  it('step by step, as with a wheel, you come straight before the shelves too', () => {
    const body = bodyIn(place);
    for (let n = 0; n < 6; n++) body.nearer(1.35, 150, 500), run(body, 0.1);
    run(body);
    expect(body.state).toBe('shelf');
    expect(body.goal.yaw).toBe(0);
    for (let n = 0; n < 9; n++) body.nearer(1 / 1.35, 150, 500), run(body, 0.1);
    expect(run(body).at).toBe('first');
  });

  it('a window, a doorway or a picture is stood before, or else looked at', () => {
    for (const sight of place.sights) {
      const body = bodyIn(place);
      const to = standBefore(place, phone, sight);
      body.toSight(sight);
      run(body, 3, (p) => inside(place, p));
      const [x, , deep] = project(body.view, phone, sight.at);
      if (to) {
        expect(Math.abs(x - 206)).toBeLessThan(4);
        const backToTheWall = Math.min(body.view.x - place.left, place.right - body.view.x) < 0.31; // a wide window in a narrow room
        expect(Math.abs((sight.wide * phone.aim) / deep / phone.width - (sight.name === 'picture' ? 0.75 : 0.88))).toBeLessThan(backToTheWall ? 0.3 : 0.13);
        expect(place.blocks.every(() => between(place, [body.view.x, 1.5, body.view.z], [body.view.x, 1.5, body.view.z]).size === 0)).toBe(true);
        expect(body.at).toBe('away');
        body.toSight(sight); // once more: back
      } else body.home();
      expect(run(body).at).toBe('first');
    }
  });

  it('on the floor you stand clear of walls, shelves and things, with your eyes on what you looked at', () => {
    for (let n = 0; n < 150; n++) {
      const body = bodyIn(place);
      const before = firstView(place, phone);
      body.toFloor(place.left + chance() * (place.right - place.left), chance() * place.back);
      run(body, 3, (p) => inside(place, p));
      const { view } = body;
      expect(view.z).toBeGreaterThanOrEqual(1.299);
      expect(between(place, [view.x, 0.3, view.z], [view.x, 0.31, view.z], 0.15).size).toBe(0);
      const [cx, cy] = middle(phone);
      const d = rayAt(before, phone, cx, cy);
      const t = reach(place, before, d);
      const [x] = project(view, phone, [before.x + d[0] * t, before.y + d[1] * t, before.z + d[2] * t]);
      expect(bare(place, view, phone)).toBe(false);
      if (body.at !== 'away' || body.state === 'shelf') {
        expect(view.yaw).toBe(body.at === 'first' ? before.yaw : 0); // before the shelves you stand straight before them
        continue;
      }
      expect(Math.abs(view.pitch)).toBeLessThanOrEqual(GLANCE + 1e-6);
      const [left, right] = turnLimits(place, phone, view);
      const [dx, dz] = [before.x + d[0] * t - view.x, before.z + d[2] * t - view.z];
      if (bare(place, { ...view, pitch: 0, yaw: Math.atan2(dx, -dz) }, phone)) continue; // then on to something to see
      if (view.yaw > left + 0.01 && view.yaw < right - 0.01) expect(Math.abs(x - cx)).toBeLessThan(3);
    }
  });

  it('after a thousand gestures somebody is still in the room, and every place has a way back', { timeout: 90_000 }, () => {
    const body = bodyIn(place);
    const spot = (): [number, number] => [chance() * 412, 110 + chance() * 580];
    const clear = (p: Pose) => {
      inside(place, p);
      // Not in a thing, unless that has stepped aside for where you go. On the way there is a hand's breadth to spare.
      const { away } = body;
      return [...between(place, [p.x, p.y, p.z], [p.x, p.y, p.z])].every((id) => away.has(id));
    };
    let through = 0;
    // The part of the house that isn't for show stays out of the picture, also on the way.
    const beyond = [...(place.past ? [0.2, 1, 2, 2.4].flatMap((dx) => [-0.6, 0, 0.15].map((dz) => [place.past![0] + dx, place.past![1] + dz])) : []), ...(place.gaps ?? []).flatMap(({ from: [x, z] }) => [0.1, 0.6, 1.2].flatMap((dx) => [0.1, 0.6].map((dz) => [x + dx, z + dz])))]
      .flatMap(([x, z]) => [0.1, 0.9, 1.6, 2.4].map((y): Three => [x, y, z]));
    const shows = (p: Pose) => beyond.some((at) => {
      const [px, py, deep] = project(p, phone, at);
      return deep > 0 && px > 0 && px < phone.width && py > 0 && py < phone.height && !walled(place, [p.x, p.y, p.z], at);
    });
    let shown = 0;

    for (let n = 0; n < 1000; n++) {
      const what = Math.floor(chance() * 9);
      const [x, y] = spot();
      if (what < 3) drag(body, [x, y], spot(), chance() < 0.4);
      else if (what === 3) {
        body.touch();
        body.spread(x, y, 120);
        const to = 120 * Math.exp((chance() - 0.5) * 3);
        for (let i = 1; i <= 10; i++) body.squeeze(x, y, 120 + ((to - 120) * i) / 10), body.step(1 / 60);
        body.release();
      } else if (what === 4) {
        const s = shelves[Math.floor(chance() * shelves.length)];
        body.toShelf(s.left + chance() * (s.right - s.left), (s.floor + s.tallest) / 2, distance(s));
      } else if (what === 5) body.toFloor(place.left + chance() * 4, chance() * 5);
      else if (what === 6 && place.sights.length) body.toSight(place.sights[Math.floor(chance() * place.sights.length)]);
      else if (what === 7) body.nearer(Math.exp(chance() - 0.5), x, y);
      else body.shift(Math.sign(chance() - 0.5), Math.sign(chance() - 0.5));
      run(body, chance() * 1.2, (p) => void ((through += Number(!clear(p))), (shown += Number(shows(p)))));
      expect(KEYS.every((k) => Number.isFinite(body.view[k]))).toBe(true);
      run(body);
      if (body.state === 'room' && Math.abs(body.view.pitch) < 0.05) expect([what, body.view, bare(place, body.view, phone)]).toEqual([what, body.view, false]);
      expect(clear(body.view) || [what, body.view, body.state, between(place, [body.view.x, body.view.y, body.view.z], [body.view.x, body.view.y, body.view.z])]).toBe(true);
      if (n % 25 === 0) {
        body.home();
        run(body, 4, (p) => inside(place, p));
        expect([n, what, body.at]).toEqual([n, what, body.last]);
      }
    }
    expect(shown).toBe(0);
    expect(through).toBe(0);
  });

  it('a thing that is moved or taken away changes only where it stands in the way', () => {
    const s = shelves.at(-1)!;
    const groups = new Set(place.blocks.map((b) => b.group));
    for (const id of groups) {
      const without = { ...place, blocks: place.blocks.filter((b) => b.group !== id) };
      const p = shelfPose(without, phone, (s.left + s.right) / 2, (s.floor + s.tallest) / 2, distance(s));
      expect(aside(without, phone, p).has(id)).toBe(false);
    }
  });

  it('the picture of the first screen has the bookcase where its frame says', () => {
    const frame: Frame = { width: 412, height: 470, top: 48, bottom: 72, side: 10 };
    const p = framedView(place, frame);
    const lens: Lens = { ...frame, right: 0, aim: p.f };
    const at = corners.map((c) => project(p, lens, c));
    expect(Math.min(...at.map((a) => a[1]))).toBeGreaterThanOrEqual(47.9);
    expect(Math.max(...at.map((a) => a[1]))).toBeLessThanOrEqual(398.1);
    expect(Math.min(...at.map((a) => a[0]))).toBeGreaterThanOrEqual(9.9);
    expect(Math.max(...at.map((a) => a[0]))).toBeLessThanOrEqual(402.1);
    // Stepping in, you stay on your spot: the picture only grows.
    const first = firstView(place, phone);
    expect([p.x, p.y, p.z, p.yaw]).toEqual([first.x, first.y, first.z, first.yaw]);
    expect(fit(seenFrom(place, p), covered(seenFrom(place, p), frame))).toBeGreaterThanOrEqual(p.f - 1e-6);
  });
});

describe('a walk', () => {
  const a: Pose = { x: 2.9, y: 1.55, z: 4.25, yaw: -0.426, pitch: 0, rise: -0.1, f: 611, far: 4.67 };
  const b: Pose = { x: 0.4, y: 0.4, z: 0.9, yaw: 0, pitch: 0, rise: -0.14, f: 611, far: 0.9 };

  it('begins and ends where it should', () => {
    for (const key of KEYS) {
      expect(path(a, b)(0)[key]).toBeCloseTo(a[key], 6);
      expect(path(a, b)(1)[key]).toBeCloseTo(b[key], 6);
    }
  });
  it('is upright first and bends at the end; and the other way round', () => {
    expect(path(a, b)(0.7).y).toBe(a.y);
    expect(path(b, a)(0.5).y).toBeGreaterThan(1.3);
  });
  it('keeps what you go to in the picture', () => {
    for (let s = 0; s <= 1; s += 0.05) {
      const [x, y] = project(path(a, b)(s), phone, [0.4, 0.27, 0]);
      expect(x > 20 && x < 392).toBe(true);
      expect(y > 60 && y < 780).toBe(true);
    }
  });
  it('starts and stops softly', () => {
    expect(walked(PACE.near, 1 / 60)).toBeLessThan(0.015);
    expect(walked(PACE.near, 0.41)).toBeGreaterThan(0.89);
    expect(walked(PACE.room, 0.6)).toBeGreaterThan(0.89);
  });
});

it('gives a little past a limit, and less and less', () => {
  expect(soft(0.5, 0, 1, 0.1)).toBe(0.5);
  expect(soft(1.1, 0, 1, 0.1)).toBeCloseTo(1.05);
  expect(soft(9, 0, 1, 0.1)).toBeLessThan(1.1);
  expect(soft(-9, 0, 1, 0.1)).toBeGreaterThan(-0.1);
});

it('leaning over, you keep your eyes on the same thing', () => {
  const p: Pose = { x: 1, y: 1.55, z: 4, yaw: -0.3, pitch: 0, rise: -0.1, f: 600, far: 4.2 };
  const at: Three = [p.x + Math.sin(p.yaw) * p.far, p.y + p.rise * p.far, p.z - Math.cos(p.yaw) * p.far];
  const [x, y] = project(leaned(p, 0.25, 0.04), phone, at);
  expect([x, y].map(Math.round)).toEqual(middle(phone).map(Math.round));
  for (const key of KEYS) expect(leaned(p, 0, 0)[key]).toBeCloseTo(p[key], 9);
});

it('with less movement you are there at once, and nothing glides', () => {
  const { place } = rooms.find((r) => !r.place.past)!;
  const body = bodyIn(place);
  body.calm = true;
  let cuts = 0;
  body.cut = () => void cuts++;
  body.toShelf(1, 1, 0.9);
  expect(cuts).toBe(1);
  expect(body.view).toEqual(body.goal);
  body.home('first');
  const before = drag(body, [300, 450], [200, 450], false);
  expect(before).toBeLessThan(25);
  const { yaw } = body.goal;
  run(body);
  expect(body.view.yaw).toBeCloseTo(yaw, 2);
  expect(smooth(0, 1, 0.5)).toBe(0.5);
  expect(eyeAt(place, 1, 1.2, 2.2)).toBeCloseTo(1.55);
  expect(onCase(place, [1, 1])).toBe(true);
});

describe('from a description', () => {
  const unit = { width: 1000, height: 2000, depth: 300, outline: undefined };
  const box = { left: -2, right: 5, back: 5, ceiling: 2.6, slope: 0 };
  const wall = { id: 'wall', x: [2, 2.2] as [number, number], y: [0, 2.6] as [number, number], z: [0.8, 3] as [number, number] };
  const plan = {
    box,
    openings: [{ id: 'light', in: 'left' as const, along: [1, 2] as [number, number], up: [0.8, 2] as [number, number] }],
    things: [
      { id: 'table', kind: 'table', at: [0.5, 0, 1] as Three },
      { id: 'bowl', kind: 'bowl', on: 'table', at: [0, 0.6, 0] as Three },
      { id: 'mat', kind: 'mat', at: [0.5, 0, 2] as Three },
    ],
  };
  const boxesOf = (kind: string) => ({ table: [[-0.4, 0, -0.4, 0.4, 0.6, 0.4]], bowl: [[-0.1, 0, -0.1, 0.1, 0.1, 0.1]], mat: [[-1, 0, -1, 1, 0.01, 1]] })[kind];
  const open = placeFrom(plan, boxesOf, unit);
  const place = placeFrom({ ...plan, solids: [wall] }, boxesOf, unit);

  it('an opening is a window, what stands on a table goes with it, and a mat is nothing to walk round', () => {
    expect(place.sights.map((s) => [s.id, s.name, s.at])).toEqual([['light', 'window', [-2, 1.4, 1.5]]]);
    expect(place.blocks.map((b) => b.group)).toEqual(['table', 'table']);
    expect([...between(place, [0.5, 0.65, 3], [0.5, 0.65, 0])]).toEqual(['table']);
  });
  it('a wall that stands free ends what you see, and you go round it', () => {
    const [here, there] = [{ ...firstView(open, phone), x: 1, z: 2 }, { ...firstView(open, phone), x: 3.4, z: 2 }];
    expect(wayRound(open, here, there)).toBe(true);
    const via = wayRound(place, here, there);
    expect(via).toHaveLength(2);
    const way = path(here, there, 0.75, via as [number, number]);
    for (let n = 0; n <= 100; n++) expect(walled(place, [way(n / 100).x, 1.5, way(n / 100).z], [way(n / 100).x, 1.5, way(n / 100).z + 1e-4], 0.05)).toBe(false);
    expect(reach(place, { x: 1, y: 1.5, z: 2 }, [1, 0, 0])).toBeCloseTo(1);
    expect(reach(open, { x: 1, y: 1.5, z: 2 }, [1, 0, 0])).toBeCloseTo(4);
  });
  it('what is taken away changes nothing else', () => {
    const less = placeFrom({ ...plan, things: [] }, boxesOf, unit);
    expect({ ...less, blocks: place.blocks, marks: open.marks, things: open.things, walls: [] }).toEqual({ ...open, walls: [] });
  });
});

describe.each(rooms.filter(({ place }) => place.corners.length))('the corners of $name', ({ place }) => {
  it.each([['a phone', phone], ['a laptop', laptop]])('are a view of what they are of, on %s', (_, lens) => {
    for (const corner of place.corners) {
      const body = bodyIn(place, lens);
      expect(body.toCorner(corner)).toBe(true);
      const p = body.goal;
      inside(place, p);
      for (const b of place.blocks.filter(({ group }) => corner.shows.includes(group))) {
        const m = b.to;
        const by = -1 / (m[0] ** 2 + m[1] ** 2 + m[2] ** 2);
        const [x, , deep] = project(p, lens, [0, 4, 8].map((n) => (m[n] * m[12] + m[n + 1] * m[13] + m[n + 2] * m[14]) * by) as Three);
        expect([b.group, deep > 0 && x > 0 && x < lens.width]).toEqual([b.group, true]);
      }
      expect(body.standsBefore(corner.id)).toBe(true);
      body.toCorner(corner); // once more: back
      expect(run(body).at).toBe('first');
    }
  });

  it('stay as they are when a finger only touches the picture', () => {
    for (const corner of place.corners) {
      const body = bodyIn(place);
      body.toCorner(corner);
      const { yaw } = run(body).view;
      body.touch();
      body.drop(60);
      expect(run(body).view.yaw).toBeCloseTo(yaw, 3);
    }
  });

  it('are left alone when a thing stands where you would stand', () => {
    for (const corner of place.corners) {
      const [x, , z] = corner.eye;
      const chest = { group: 'chest', half: [0.2, 0.4, 0.2] as Three, to: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -0.4, -z, 1] };
      const body = bodyIn({ ...place, blocks: [...place.blocks, chest] });
      expect(body.toCorner(corner)).toBe(false);
    }
  });
});
