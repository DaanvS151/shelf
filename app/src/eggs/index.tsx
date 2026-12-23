/** Small surprises: when it's about the book somebody comes from, something of that book passes by. */
import { useEffect, useRef } from 'react';
import { reducedMotion } from '../lib/router';
import atticus from './atticus';
import becky from './becky';
import type { Scene } from './draw';
import elizabeth from './elizabeth';
import gandalf from './gandalf';
import granny from './granny';
import jo from './jo';
import nemo from './nemo';
import ramotswe from './ramotswe';
import vimes from './vimes';

/** Poirot has no scene of his own: with him, everything that is crooked is put straight (people.css). */
export const SCENES: Record<string, Scene> = { atticus, becky, elizabeth, gandalf, granny, jo, nemo, ramotswe, vimes };
export const ORDER = 3.4;

/** Plays once over the whole screen; a tap anywhere ends it and does what it was meant to do. `ground` is what it walks on. */
export default function Egg({ who, ground, onDone }: { who: string; ground?: () => number | undefined; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const under = useRef(ground);
  under.current = ground;
  useEffect(() => {
    const scene = SCENES[who];
    if (reducedMotion()) return done.current();
    const enough = () => done.current();
    addEventListener('pointerdown', enough, { once: true });
    const end = () => removeEventListener('pointerdown', enough);
    if (!scene) {
      const later = setTimeout(enough, ORDER * 1000);
      return () => (clearTimeout(later), end());
    }
    const el = canvas.current!;
    const c = el.getContext('2d');
    if (!c) return (end(), done.current());
    const [w, h] = [innerWidth, innerHeight];
    const sharp = Math.min(2, devicePixelRatio || 1);
    el.width = w * sharp;
    el.height = h * sharp;
    const view = { w, h, ground: under.current?.() ?? h - 90, ink: getComputedStyle(el).color };
    let start: number | undefined;
    let frame = requestAnimationFrame(function draw(now) {
      start ??= now;
      const t = (now - start) / 1000;
      if (t > scene.lasts) return done.current();
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.clearRect(0, 0, w, h);
      scene.paint(c, t, view);
      frame = requestAnimationFrame(draw);
    });
    return () => (cancelAnimationFrame(frame), end());
  }, [who]);
  return <canvas ref={canvas} className="egg" aria-hidden />;
}
