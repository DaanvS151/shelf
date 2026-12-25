/**
 * The first time that something is drawn with a program, the graphics chip is asked how making it went and what it
 * takes. Each question waits for an answer, and for a whole room at once that is half a second on a phone. So they
 * are asked beforehand, a few at a time, between pictures. The pictures on what is new go to the chip then too.
 */
import { Mesh, Texture, type Material, type Object3D, type ShaderMaterial, type WebGLProgram, type WebGLRenderer } from 'three';

const SLICE = 3; // ms
const asked = new WeakSet<WebGLProgram>();

export async function warm(renderer: WebGLRenderer, fresh?: Object3D, pause = 12) {
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < SLICE) return;
    await new Promise((go) => setTimeout(go, pause));
    since = performance.now();
  };
  for (const program of [...(renderer.info?.programs ?? [])]) {
    if (asked.has(program)) continue;
    asked.add(program);
    await breathe();
    if (!renderer.info.programs!.includes(program)) continue; // thrown away meanwhile
    program.getUniforms();
    program.getAttributes();
  }
  const pictures = new Set<Texture>();
  fresh?.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const material of [o.material].flat() as Material[])
      for (const { value } of Object.values((material as ShaderMaterial).uniforms ?? {})) if (value instanceof Texture && !value.isRenderTargetTexture && value.image) pictures.add(value);
  });
  for (const picture of pictures) {
    if (!picture.version || (renderer.properties.get(picture) as { __version?: number }).__version === picture.version) continue; // nothing to bring, or it is there
    await breathe();
    renderer.initTexture(picture);
  }
}
