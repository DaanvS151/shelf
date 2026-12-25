/**
 * What never moves against each other and differs only in its colour and finish is drawn as one: the walls and the
 * ceiling, the pot and the earth in it. Done when a room or a thing is opened, from the pieces in its file; so a thing
 * can still be moved or taken away, as it is only gathered within itself.
 */
import { BufferAttribute, type BufferGeometry, Mesh, type ShaderMaterial, type Texture, type Vector2, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** What pieces drawn as one may differ in: each corner says it (see GATHERED in room.ts), and not the material. */
const own = ({ colour, gloss, relief, metal, often, blur }: ShaderMaterial['uniforms']) => ({
  paint: [...(colour.value as Vector3), gloss.value as number],
  grain: [...(relief.value as Vector3), metal.value as number],
  finish: [...(often.value as Vector2), blur.value as number],
});

/** These have more that is their own: a lamp in them, a pile, a thickness. Or an order in which they are drawn. */
const ALONE = ['CLOTH', 'SHEEN', 'DIMS', 'WIRE', 'FLAT', 'OUTSIDE', 'MIRRORED', 'SHEER', 'STEPS_ASIDE'];

const names = new WeakMap<object, number>();
let known = 0;
const nameOf = (one: object) => names.get(one) ?? (names.set(one, ++known), known);

/** Pieces with the same of this can go together. */
function alike({ geometry, material }: Mesh<BufferGeometry, ShaderMaterial>): string {
  const { map, fine, lit, around } = material.uniforms;
  return JSON.stringify([Object.keys(material.defines).sort(), material.side, [map, fine, lit, around].map(({ value }) => nameOf(value as Texture)), Object.keys(geometry.attributes).sort()]);
}

/** The same with fewer pieces. */
export function gathered(meshes: Mesh<BufferGeometry, ShaderMaterial>[]): Mesh<BufferGeometry, ShaderMaterial>[] {
  const groups = new Map<string | Mesh, typeof meshes>();
  for (const mesh of meshes) {
    const key = ALONE.some((name) => name in mesh.material.defines) || Object.hasOwn(mesh, 'onBeforeRender') ? mesh : alike(mesh);
    groups.set(key, [...(groups.get(key) ?? []), mesh]);
  }
  return [...groups.values()].flatMap((those) => {
    if (those.length === 1) return those[0];
    const [{ material }] = those;
    const geometry = mergeGeometries(
      those.map((mesh) => {
        const with_ = mesh.geometry.clone();
        for (const [name, value] of Object.entries(own(mesh.material.uniforms))) with_.setAttribute(name, new BufferAttribute(Float32Array.from({ length: with_.getAttribute('position').count * value.length }, (_, n) => value[n % value.length]), value.length));
        return with_;
      }),
    );
    if (!geometry) return those; // not made alike after all
    const one = new Mesh(geometry, material.clone());
    one.material.uniforms = material.uniforms; // they go on changing with the light
    one.material.defines.GATHERED = '';
    one.name = one.material.name = those.map(({ name, material: m }) => name || m.name).join(' ');
    return one;
  });
}
