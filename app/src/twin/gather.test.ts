import { BoxGeometry, Mesh, ShaderMaterial, Texture, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { gathered } from './gather';

const [map, around] = [new Texture(), new Texture()];
const evening = { value: 0 };
const piece = (colour: number, more: { map?: Texture; defines?: Record<string, string> } = {}) =>
  new Mesh(
    new BoxGeometry(),
    new ShaderMaterial({
      defines: { ...more.defines },
      uniforms: { evening, colour: { value: new Vector3(colour, 0, 0) }, gloss: { value: 0.5 }, relief: { value: new Vector3() }, metal: { value: 0 }, often: { value: new Vector2(1, 1) }, blur: { value: 2 }, map: { value: more.map ?? map }, fine: { value: map }, lit: { value: map }, around: { value: around } },
    }),
  );

describe('pieces that never move against each other', () => {
  it('are drawn as one, each in its own colour', () => {
    const [one, ...more] = gathered([piece(0.25), piece(0.75)]);
    expect(more).toEqual([]);
    const paint = one.geometry.getAttribute('paint');
    expect(paint.count).toBe(2 * new BoxGeometry().getAttribute('position').count);
    expect([paint.getX(0), paint.getX(paint.count - 1), paint.getW(0)]).toEqual([0.25, 0.75, 0.5]);
  });

  it('go on changing with the light of the room', () => {
    const [one] = gathered([piece(0.25), piece(0.75)]);
    expect(one.material.uniforms.evening).toBe(evening);
  });

  it('stay apart with another picture, or with something of their own', () => {
    expect(gathered([piece(1), piece(1, { map: new Texture() })])).toHaveLength(2);
    expect(gathered([piece(1, { defines: { STEPS_ASIDE: '' } }), piece(1, { defines: { STEPS_ASIDE: '' } })])).toHaveLength(2);
    const hand = piece(1);
    hand.onBeforeRender = () => {};
    expect(gathered([hand, piece(1)])).toHaveLength(2);
  });
});
