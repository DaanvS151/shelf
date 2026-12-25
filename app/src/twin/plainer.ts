/**
 * What a phone refuses to draw is drawn in a plainer way, and what the phone said about it is kept.
 *
 * Every maker of phones has its own translator for what we ask of the graphics chip. One that refuses
 * a material says so only in a log that nobody reads, and what is made of it isn't there.
 */
import { Mesh, MeshBasicMaterial, ShaderMaterial, type Material, type Object3D, type Texture, type WebGLProgram, type Vector3, type WebGLRenderer } from 'three';
import { note } from '../lib/diary';
import { keep } from '../lib/keep';

/** What a material can do without, the first thing first. */
const EXTRAS = ['SHADED', 'FINE', 'SHINY', 'SHEEN', 'VELVET', 'WIRE', 'CLOTH'];

/** The same material with less: without the extras, and then only its picture in its colour. */
export function plainer(material: Material): Material | undefined {
  if (!(material instanceof ShaderMaterial)) return undefined;
  const { map, colour } = material.uniforms as { map?: { value: Texture }; colour?: { value: Vector3 } };
  if (EXTRAS.some((name) => name in material.defines)) {
    const less = material.clone();
    less.uniforms = material.uniforms; // they go on changing with the light
    for (const name of EXTRAS) delete less.defines[name];
    less.needsUpdate = true;
    return less;
  }
  if (!colour) return undefined;
  const flat = new MeshBasicMaterial({ name: material.name, side: material.side, ...('HAS_MAP' in material.defines && map && { map: map.value }) });
  flat.color.setRGB(...colour.value.toArray()).multiplyScalar(0.5);
  return Object.assign(flat, { uniforms: material.uniforms }); // it does nothing with them, but whatever moves goes on setting them
}

/**
 * Watches the renderer; `again` is asked for another picture once there is something else to draw. What it gives makes a
 * part plainer that isn't in the scene yet: a refusal is only heard once, by whatever is drawn with that program first.
 */
export function mind(renderer: WebGLRenderer, scene: Object3D, again: () => void): (part: Object3D) => void {
  onlyOfRefused(renderer.getContext());
  const refused = new WeakSet<object>();
  const mend = (part: Object3D) => {
    const names = new Set<string>();
    const instead = new Map<Material, Material | undefined>();
    part.traverse((o) => {
      if (!(o instanceof Mesh) || Array.isArray(o.material)) return;
      const material = o.material as Material;
      const { programs } = renderer.properties.get(material) as { programs?: Map<string, WebGLProgram> };
      if (![...(programs?.values() ?? [])].some((p) => refused.has(p.program as object))) return; // it can be tried before it is drawn (see warm.ts)
      names.add(material.name || material.type);
      if (!instead.has(material)) instead.set(material, plainer(material));
      o.material = instead.get(material) ?? material;
    });
    return names;
  };
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const said = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join(' | ').trim();
    refused.add(program);
    queueMicrotask(() => {
      const names = mend(scene);
      const chip = gl.getExtension('WEBGL_debug_renderer_info');
      const before = keep.get('refused')?.split('\n') ?? [];
      const line = `${[...names].join(', ') || 'something'}: ${said.slice(0, 400) || 'no reason given'} (${chip ? gl.getParameter(chip.UNMASKED_RENDERER_WEBGL) : 'unknown chip'})`;
      console.error(`Not drawn as it should be: ${line}`);
      note('plainer', { what: [...names].join(', ') || 'something', chip: chip ? String(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL)) : undefined });
      if (!before.includes(line)) keep.set('refused', [...before, line].slice(-6).join('\n'));
      again();
    });
  };
  return mend;
}

/** For every program three asks what the chip has to say about it, three times, and each time the page waits for the answer. That only matters when it was refused. */
export function onlyOfRefused(gl: Pick<WebGLRenderingContext, 'getProgramInfoLog' | 'getShaderInfoLog' | 'getProgramParameter' | 'LINK_STATUS'>) {
  const [ofProgram, ofShader] = [gl.getProgramInfoLog.bind(gl), gl.getShaderInfoLog.bind(gl)];
  let fine = false; // the program that was asked about last; its shaders come after it
  gl.getProgramInfoLog = (program) => ((fine = Boolean(gl.getProgramParameter(program, gl.LINK_STATUS))) ? '' : ofProgram(program));
  gl.getShaderInfoLog = (shader) => (fine ? '' : ofShader(shader));
}
