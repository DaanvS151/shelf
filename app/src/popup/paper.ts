/** The paper itself: its grain, its pale cut edge, and the light that comes through it. */
import { CanvasTexture, Color, DoubleSide, LinearMipmapLinearFilter, Matrix4, MeshDepthMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Material, ShaderChunk, type Texture } from 'three';
import { dice } from './draw';
import type { Card } from './scene';

export interface Tone {
  /** The colour at the top and at the foot: paper that was washed over once. */
  top: string;
  low?: string;
  /** How much it gives light by itself, in the dark. */
  glow?: number;
  /** Until how high the lower colour reaches. */
  high?: number;
}

let grain: Texture | undefined;
/** Fibres and grain, the same for every sheet: small, and it repeats without a seam. */
export function grainOf(): Texture {
  if (grain) return grain;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const d = dice('paper');
  const image = pen.createImageData(size, size);
  for (let n = 0; n < size * size; n++) {
    const v = 236 + Math.floor((d() - 0.5) * 22);
    image.data.set([v, v, v, 255], n * 4);
  }
  pen.putImageData(image, 0, 0);
  // Dyed by hand: here a little more colour, there a little less.
  for (let n = 0; n < 46; n++) {
    const [x, y, r, light] = [d() * size, d() * size, 40 + d() * 60, d() < 0.6];
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        const spot = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        spot.addColorStop(0, light ? 'rgba(255,255,255,0.09)' : 'rgba(170,160,160,0.045)');
        spot.addColorStop(1, light ? 'rgba(255,255,255,0)' : 'rgba(150,140,140,0)');
        pen.fillStyle = spot;
        pen.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
  }
  pen.lineCap = 'round';
  for (let n = 0; n < 420; n++) {
    const [x, y, a, long] = [d() * size, d() * size, d() * 7, 4 + d() * 16];
    pen.strokeStyle = d() < 0.5 ? `rgba(255,255,255,${0.1 + d() * 0.25})` : `rgba(120,110,100,${0.05 + d() * 0.12})`;
    pen.lineWidth = 0.5 + d() * 0.9;
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        pen.beginPath();
        pen.moveTo(x + dx, y + dy);
        pen.quadraticCurveTo(x + dx + Math.cos(a) * long * 0.5 + 2, y + dy + Math.sin(a) * long * 0.5, x + dx + Math.cos(a) * long, y + dy + Math.sin(a) * long);
        pen.stroke();
      }
  }
  grain = new CanvasTexture(canvas);
  grain.wrapS = grain.wrapT = RepeatWrapping;
  grain.colorSpace = SRGBColorSpace;
  grain.minFilter = LinearMipmapLinearFilter;
  grain.anisotropy = 4;
  grain.repeat.set(2.6, 2.6);
  return grain;
}

export const MOST_SHEETS = 40;
export const MOST_PARTS = 48;
const MOVES = { rock: 1, drift: 2, bob: 3, turn: 4, flap: 5 } as const;

/** What changes from one picture to the next, for all the paper of one opening. */
export interface Now {
  /** Where the left and the right half of every fold are. */
  sheets: { value: Matrix4[] };
  /** How far each part is bent over by a finger, in radians. */
  hops: { value: number[] };
  time: { value: number };
  /** 0 shut, 1 flat open. */
  open: { value: number };
  /** How far the sheets are from each other, next to when they stand. */
  near: { value: number };
  /** 0 by day, 1 at night. */
  dark: { value: number };
}
export const nothingYet = (dark: number): Now => ({
  sheets: { value: Array.from({ length: MOST_SHEETS }, () => new Matrix4()) },
  hops: { value: Array.from({ length: MOST_PARTS }, () => 0) },
  time: { value: 0 },
  open: { value: 0 },
  near: { value: 0 },
  dark: { value: dark },
});

/** Everything about a card that its corners have to know. The order is that of the attributes below. */
const rgb = new Color();
export function cornerOf({ tone, lift = 0, move }: Card, part: number, sheet: number): number[] {
  const { top, low = top, glow = 0, high = 0.6 } = tone;
  const [t, l] = [rgb.set(top).toArray(), rgb.set(low).toArray()];
  const [x, y] = move?.about ?? [0, 0];
  return [...t, high, ...l, glow, move ? MOVES[move.how] : 0, move?.far ?? 0, move?.takes ?? 1, move?.after ?? 0, x, y, part, lift, sheet];
}
export const ATTRIBUTES: [name: string, size: number][] = [['aTop', 4], ['aLow', 4], ['aMove', 4], ['aSpot', 4], ['aSheet', 1]];

const MOVED = `
attribute vec4 aTop; // colour at the top, and how high that is
attribute vec4 aLow; // colour at the foot, and how much it shines
attribute vec4 aMove; // how, how far, seconds, when
attribute vec4 aSpot; // about where, which part, how far in front
attribute float aSheet;
uniform mat4 uSheets[${MOST_SHEETS}];
uniform float uHops[${MOST_PARTS}];
uniform float uTime;
uniform float uOpen;
uniform float uNear;
vec3 moved(vec3 p) {
  float phase = (uTime + aMove.w) / aMove.z * 6.2831853;
  float wave = sin(phase) * aMove.y * uOpen;
  if (aMove.x > 1.5 && aMove.x < 2.5) p.x += wave;
  else if (aMove.x > 2.5 && aMove.x < 3.5) p.y += wave;
  else if (aMove.x > 4.5) p.y = aSpot.y + (p.y - aSpot.y) * (0.62 + 0.38 * cos(phase));
  else if (aMove.x > 0.5) {
    float a = aMove.x > 3.5 ? phase : wave;
    vec2 q = p.xy - aSpot.xy;
    p.xy = aSpot.xy + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  }
  float h = uHops[int(aSpot.z + 0.5)];
  p = vec3(p.x, p.y * cos(h) - p.z * sin(h), p.y * sin(h) + p.z * cos(h));
  p.y += abs(h) * 0.24; // what is touched jumps, and that is seen from the front too
  // The flatter the sheets lie on each other, the less room there is between them.
  p.z += aSpot.w * uNear;
  return (uSheets[int(aSheet + 0.5)] * vec4(p, 1.0)).xyz;
}`;

/** Right beside a flame it doesn't get brighter any more, or a white beard burns out. */
const LAMPS = ShaderChunk.lights_pars_begin.replaceAll('pow( lightDistance, decayExponent )', 'pow( max( lightDistance, 0.42 ), decayExponent )');

type Shader = Parameters<Material['onBeforeCompile']>[0];
const move = (shader: Shader, now: Now, more = '') => {
  Object.assign(shader.uniforms, { uSheets: now.sheets, uHops: now.hops, uTime: now.time, uOpen: now.open, uNear: now.near, uDark: now.dark });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${MOVED}`).replace('#include <begin_vertex>', `vec3 transformed = moved(position);${more}`);
};

/** All the paper of one opening is one thing to draw. */
export function paper(now: Now): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ map: grainOf(), roughness: 0.94, metalness: 0, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    move(shader, now, `
      vCard = vec3(position.y, 1.0 - step(0.5, abs(normal.z)), aTop.w);
      vTop = aTop.rgb;
      vLow = aLow;`);
    const passed = `
varying vec3 vCard;
varying vec3 vTop;
varying vec4 vLow;`;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${passed}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      objectNormal = mat3(uSheets[int(aSheet + 0.5)]) * objectNormal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${passed}
uniform float uDark;`)
      .replace('#include <lights_pars_begin>', LAMPS)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 plain = diffuseColor.rgb;
      vec3 wash = mix(vLow.rgb, vTop, smoothstep(0.0, vCard.z, vCard.x));
      // Where it was cut you see the paper itself, and where it is glued less light comes.
      diffuseColor.rgb *= mix(wash, mix(wash, vec3(1.0, 0.98, 0.93), 0.55), vCard.y) * mix(0.74, 1.0, smoothstep(-0.01, 0.09, vCard.x));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += wash * plain * vLow.a * mix(0.12, 1.0, uDark);`);
  };
  material.customProgramCacheKey = () => 'paper';
  return material;
}

/** And its shadow, which moves along. */
export function shade(now: Now): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ side: DoubleSide });
  material.onBeforeCompile = (shader) => move(shader, now);
  material.customProgramCacheKey = () => 'paper shadow';
  return material;
}
