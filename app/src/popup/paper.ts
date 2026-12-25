/** The paper itself: its grain, its pale cut edge, and the light that comes through it. */
import { CanvasTexture, Color, DoubleSide, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { dice } from './draw';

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

const HEAD = `
varying vec2 vCard;
varying float vEdge;`;

/** `dark`: 0 by day, 1 at night, shared by everything in one scene. */
export function paper({ top, low = top, glow = 0, high = 0.6 }: Tone, dark: { value: number }): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ map: grainOf(), roughness: 0.94, metalness: 0, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTop: { value: new Color(top) }, uLow: { value: new Color(low) }, uHigh: { value: high }, uGlow: { value: glow }, uDark: dark });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vCard = position.xy;
      vEdge = 1.0 - step(0.5, abs(normal.z));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${HEAD}
      uniform vec3 uTop; uniform vec3 uLow; uniform float uHigh; uniform float uGlow; uniform float uDark;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 wash = mix(uLow, uTop, smoothstep(0.0, uHigh, vCard.y));
      vec3 plain = diffuseColor.rgb;
      diffuseColor.rgb *= mix(wash, mix(wash, vec3(1.0, 0.98, 0.93), 0.55), vEdge);
      // Where it is glued less light comes.
      diffuseColor.rgb *= mix(0.74, 1.0, smoothstep(-0.01, 0.09, vCard.y));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += wash * plain * uGlow * mix(0.12, 1.0, uDark);`);
  };
  material.customProgramCacheKey = () => 'paper';
  return material;
}
