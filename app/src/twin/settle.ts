/**
 * Standing still, the picture sharpens; while you move, you see the quick one.
 *
 * At rest the scene is drawn some more times, each time a part of a pixel further, and all of these are added up
 * out of sight: what is on the screen stays as it is. Then the sum is laid over it, so slowly that nobody sees it
 * come, and after that nothing is drawn any more. What is kept is only how much the two pictures differ. So when
 * the camera sets off, that difference goes along with the shelves and melts away within a few frames.
 *
 * `still` holds the quick picture that is on the screen, or one of the shots. `sum` holds what all shots together
 * come to, and then what that adds to the quick picture, from -1 to 1. It has ten bits for each colour: enough for
 * half a step of a screen, half as large as a target for light, and every phone can add up in it.
 *
 * What still moves then, as dust does, is in neither of them: `over` draws it over the picture that stands still.
 */
import { AddEquation, CustomBlending, DepthTexture, HalfFloatType, LinearFilter, LinearMipmapNearestFilter, Matrix3, Matrix4, Mesh, OneFactor, OrthographicCamera, PlaneGeometry, ReverseSubtractEquation, RGBFormat, ShaderMaterial, SrcAlphaFactor, SRGBColorSpace, type TextureDataType, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer } from 'three';

const SHOTS = 8;
const FEWEST = 4; // with fewer than this it is not better than the quick picture
const LONGEST = 1.1; // seconds for all shots: a slow or hot phone stops there
const STEPS = 15; // in which the sum is laid over the quick picture
const COMES = 0.75; // seconds that takes; longer when pictures come slowly, for no step may be larger
const EASE = 1 / STEPS; // the part of it that is the soft start, and as much the soft end
const GOES = 0.17; // and until it is gone when the camera sets off
const CHANGES = 0.9; // and for something new to show: that can differ much more, so it goes on in every frame
const WIDTH = 0.33; // how far shots lie from the middle of a pixel (as the sigma of a bell), in pixels
const FINE = -0.4; // so much finer may a shot read the pictures on books and wood: a step in their smaller versions
const TEN = 'UNSIGNED_INT_2_10_10_10_REV' as unknown as TextureDataType; // three has no name for it, and takes that of WebGL

const NIL = 512 / 1023; // no difference, in `sum`: half of what it can hold

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * The quick picture. It can have been drawn with fewer pixels, and is then drawn out without steps or blur.
 *
 * All sums are made with colours as they are on the screen and not with light, because the edges in the quick
 * picture are smoothed that way too: in light, thin books would get another colour. What that costs in light (up to
 * 1 % for a shelf full of titles) is measured over the whole picture, and given back.
 */
const QUICK = /* glsl */ `
uniform sampler2D still;
uniform vec2 size;
uniform float share;
varying vec2 vAt;
vec3 quick() {
  if (share == 1.0) return texelFetch(still, ivec2(gl_FragCoord.xy), 0).rgb;
  // Catmull and Rom's curve through the nearest dots, read as pairs.
  vec2 at = vAt * size * share, middle = floor(at - 0.5) + 0.5, f = at - middle;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f);
  vec2 bc = b + c, most = size * share - 0.5;
  #define DOTS(p) texture2D(still, clamp(p, vec2(0.5), most) / size).rgb
  vec2 near = middle + c / bc, before = middle - 1.0, after = middle + 2.0;
  vec3 sum = DOTS(near) * bc.x * bc.y + DOTS(vec2(near.x, before.y)) * bc.x * a.y + DOTS(vec2(near.x, after.y)) * bc.x * d.y + DOTS(vec2(before.x, near.y)) * a.x * bc.y + DOTS(vec2(after.x, near.y)) * d.x * bc.y;
  return clamp(sum / (bc.x * bc.y + bc.x * (a.y + d.y) + bc.y * (a.x + d.x)), 0.0, 1.0);
}`;

/** `part`: how much of it counts, what is added to that, and how much stays of what was there. All of it in the light it is shown in. */
const ADD = /* glsl */ `${QUICK}
uniform vec3 part;
varying float gain;
void main() { gl_FragColor = vec4(quick() * part.x * gain + part.y + part.z * float(${NIL}) * (1.0 - gain), part.z * gain); }`;

/** The light of the quick picture and of the sharp one, by 64 dots spread over each part; its smallest version is the mean of all, for its sides can be halved. */
const WEIGH = /* glsl */ `
uniform sampler2D still, sum;
uniform vec2 size;
uniform float share;
float light(vec3 c) { return dot(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)), vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  float was = 0.0, is = 0.0;
  for (int n = 0; n < 64; n++) {
    vec2 at = (gl_FragCoord.xy - 0.5 + (vec2(n % 8, n / 8) + 0.5) / 8.0) / vec2(64.0, 128.0);
    at = (floor(at * size) + 0.5) / size;
    vec3 c = texture2D(still, at * share).rgb;
    was += light(c) / 64.0;
    is += light(clamp(c + (texture2D(sum, at).rgb - float(${NIL})) * 2.0, 0.0, 1.0)) / 64.0;
  }
  gl_FragColor = vec4(was, is, 0.0, 1.0);
}`;

const EVEN = /* glsl */ `
uniform sampler2D means;
uniform float weight, fair;
varying vec2 vAt;
varying float gain;
void main() {
  vAt = uv;
  vec2 mean = textureLod(means, vec2(0.5), 20.0).rg;
  gain = 1.0 + weight * fair * (mean.x / max(0.001, mean.y) - 1.0) / 2.25; // a colour goes up with light to the power of 1/2.25
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const SHOW = /* glsl */ `${QUICK}
uniform sampler2D sum;
uniform float weight;
varying float gain;
uniform mat3 back; // from this place on the screen to where the same part of the room was
void main() {
  vec3 c = quick();
  if (weight > 0.0) {
    vec3 was = back * vec3(vAt * 2.0 - 1.0, 1.0);
    vec2 at = was.xy / was.z * 0.5 + 0.5;
    if (at == clamp(at, 0.0, 1.0)) c += weight * (texture2D(sum, at).rgb - float(${NIL})) * 2.0;
  }
  c *= gain;
  // Each dot rounds up or down at another moment, so that nothing goes up a step of the screen all at once. What is a whole step stays that.
  if (weight > 0.0) c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.98 / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

/** The n-th of a row of points that lie evenly between 0 and 1, wherever you stop. */
export function spread(n: number, base: number): number {
  let [at, part] = [0, 1];
  for (; n > 0; n = Math.floor(n / base)) at += (n % base) * (part /= base);
  return at;
}

/** Where shot n (from 0) lies in the pixel: most of them near its middle, a few just outside it. Each second one lies opposite the one before it, so that nothing shifts. */
export function beside(n: number): [number, number] {
  const pair = n >> 1;
  const far = WIDTH * Math.sqrt(-2 * Math.log(1 - 0.92 * spread(pair + 1, 2)));
  const round = 2 * Math.PI * spread(pair + 1, 3) + Math.PI * (n % 2);
  return [far * Math.cos(round), far * Math.sin(round)];
}

/** The rows of strip `piece` of a picture. Each begins exactly where the one before it ends: a row between two of them would stay dark. */
export const strip = (height: number, piece: number, pieces: number): [low: number, top: number] => [Math.round((height * piece) / pieces), Math.round((height * (piece + 1)) / pieces)];

/** What a material can do in another way in each shot (see light.ts). In the quick picture all of it is 0. */
export interface Shot {
  /** How much finer pictures may be read: so many shots show more of them than one. */
  crisp: { value: number };
  /** Which point of a round lamp, of the sun or of a rough mirror it is taken by, from -1 to 1. */
  stray: { value: Vector2 };
}

/** From 0 to 1 with a short soft start and end, and evenly in between: so no step is much larger than the others. */
const soft = (t: number) => (t < EASE ? (t * t) / 2 / EASE : t > 1 - EASE ? 1 - EASE - (1 - t) ** 2 / 2 / EASE : t - EASE / 2) / (1 - EASE);

/** Whether pictures can hold light, brighter than white and in fine steps. A few phones can't, and do without. */
const keepsLight = ({ extensions }: WebGLRenderer) => extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float');

const [sight, plane, shown, before, ahead, place] = [new Matrix4(), new Matrix4(), new Matrix4(), new Matrix3(), new Vector3(), new Vector3()];

export class Settle {
  /** The share of the pixels, in width and height, that is drawn while something moves. */
  share = 1;
  private readonly still = new WebGLRenderTarget(1, 1, { format: RGBFormat, internalFormat: 'RGB8', minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: SRGBColorSpace, depthTexture: new DepthTexture(1, 1, UnsignedIntType) });
  private readonly sum = new WebGLRenderTarget(1, 1, { type: TEN, internalFormat: 'RGB10_A2', depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly means = new WebGLRenderTarget(64, 128, { type: HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapNearestFilter });
  private readonly plane = new Mesh(new PlaneGeometry(2, 2));
  private readonly flat = new OrthographicCamera();
  private readonly uniforms = { still: { value: this.still.texture }, sum: { value: this.sum.texture }, means: { value: this.means.texture }, fair: { value: 0 }, size: { value: new Vector2() }, share: { value: 1 }, part: { value: new Vector3() }, weight: { value: 0 }, back: { value: new Matrix3() } };
  private readonly add = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: EVEN, fragmentShader: ADD, depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: SrcAlphaFactor });
  private readonly weigh = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: WEIGH, depthTest: false, depthWrite: false });
  private readonly lay = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: EVEN, fragmentShader: SHOW, depthTest: false, depthWrite: false });
  /** Whether shots are added up: not on a phone that is slow as it is. */
  able = true;
  /** How far the difference has come: 0 is the quick picture, 1 the sharp one. It is seen as `soft` of this. */
  private there = 0;
  private aim = 0;
  private long = COMES;
  private goes = GOES;
  private pause = 0; // since it was last laid over
  private shots = 0; // pieces of them, see below
  private took = 0;
  /** `still` is what is on the screen. */
  private holds = false;
  /** What is seen from where `sum` was made: a point of the room on that screen. */
  private readonly was = new Matrix4();
  /** How far away is what you look at, in metres. */
  far = 1;
  /** Draws what moves while all else stands still. It gets how far away everything is, if that is known. */
  over?: (depth: DepthTexture | null) => void;
  private bare = false; // that is not in the picture itself
  private deep = false; // the depth in `still` is that of what is on the screen

  constructor(private readonly renderer: WebGLRenderer, private readonly camera: PerspectiveCamera, private readonly shot: Shot) {
    // For three this is a screen: it gets the same colours, from the same programs.
    Object.assign(this.still, { isXRRenderTarget: true });
    this.plane.frustumCulled = false;
  }

  /** The sharp picture is on its way, or there. */
  get began() {
    return this.shots > 0 || this.there > 0;
  }

  /** Something moves: the quick picture, and what is left of the sharp one. */
  move(dt: number, draw: () => void) {
    this.bare = this.deep = false;
    this.shots = this.took = this.aim = 0;
    this.there = Math.max(0, this.there - dt / this.goes);
    this.long = COMES;
    if (this.share === 1 && !this.there) {
      this.holds = false;
      return draw();
    }
    this.fetch(draw);
    this.show();
  }

  /** Nothing moves: one step on. False when it is done. */
  rest(dt: number, draw: () => void): boolean {
    if (this.there !== this.aim) {
      this.pause += dt;
      if (this.aim && this.pause < COMES / STEPS - 0.004) return true;
      this.there = Math.min(1, Math.max(0, this.there + Math.sign(this.aim - this.there) * (Math.min(this.pause, this.long / STEPS) / this.long)));
      if (Math.abs(this.aim - this.there) < 1e-3) this.there = this.aim;
      this.pause = 0;
      if (this.there || !this.aim) this.show();
      return true;
    }
    if (this.aim) return false;
    if (!this.able) {
      // Only to all pixels.
      if (this.share < 1) this.change(draw, () => (this.share = 1));
      return this.there > 0;
    }
    // Where fewer pixels are drawn while moving, a whole shot would take longer than such a picture. Then it is made in pieces.
    const pieces = Math.ceil(1 / this.share ** 2 - 0.01);
    const most = Math.max(FEWEST, 2 * Math.floor(SHOTS / pieces / 2)) * pieces;
    if (this.shots) this.took += dt;
    const late = this.took > LONGEST;
    if (this.shots < most && !(late && this.shots % (2 * pieces) === 0)) {
      this.shoot(Math.floor(this.shots / pieces), this.shots % pieces, pieces, draw);
      this.shots++;
      return true;
    }
    if (this.shots < FEWEST * pieces) return false;
    this.deep = true;
    if (this.hold(draw)) return true;
    this.merge(-0.5, NIL, 0.5);
    this.uniforms.fair.value = Number(keepsLight(this.renderer));
    if (this.uniforms.fair.value) this.pass(this.weigh, this.means);
    this.was.copy(this.sight());
    [this.there, this.aim, this.long, this.pause] = [0, 1, COMES, COMES / STEPS];
    this.goes = GOES;
    return this.rest(0, draw);
  }

  /** The quick picture once more, which is on the screen already: in a frame of its own, so that none takes longer than while moving. False when it was there. */
  hold(draw: () => void): boolean {
    if (this.holds) return false;
    this.bare = true;
    this.fetch(draw);
    if (this.share < 1 || this.there || this.over) this.show();
    return true;
  }

  /** What is on the screen once more, with what still moves where it is now. */
  again(draw: () => void) {
    this.holds ? this.show() : draw();
  }

  /** Something else is about to be seen all at once, while nothing moves: it comes in softly. */
  change(draw: () => void, now: () => void, long = CHANGES) {
    this.swap(draw, now);
    [this.aim, this.long, this.pause] = [0, long, 0];
    this.goes = long / 2;
  }

  /** Something is different from the next movement on. What is on the screen stays as it is. */
  goOn(draw: () => void, now: () => void) {
    this.swap(draw, now);
    this.aim = 1;
    this.goes = GOES;
  }

  /** Something is different from now on, but not on the screen: `sum` holds what that has more. */
  private swap(draw: () => void, now: () => void) {
    this.hold(draw);
    const weight = soft(this.there);
    this.merge(0.5, (1 - weight) * NIL, weight, weight);
    now();
    this.fetch(draw);
    this.add.blendEquation = ReverseSubtractEquation; // taken off from it
    this.merge(0.5, 0, 1);
    this.add.blendEquation = AddEquation;
    this.was.copy(this.sight());
    this.uniforms.fair.value = 0;
    [this.there, this.shots, this.took] = [1, 0, 0];
    this.show();
  }

  /** What is on the screen is lost, or has another size. */
  forget() {
    this.there = this.aim = this.shots = this.took = 0;
    this.holds = this.deep = false;
  }

  /** Draws it in one go for a picture to keep; what is on the screen stays there. */
  portrait(width: number, height: number, draw: () => void): HTMLCanvasElement {
    const { renderer } = this;
    const sheet = Object.assign(new WebGLRenderTarget(width, height, { samples: 4, colorSpace: SRGBColorSpace, internalFormat: 'RGBA8' }), { isXRRenderTarget: true });
    renderer.setRenderTarget(sheet);
    draw();
    const dots = new Uint8ClampedArray(width * height * 4);
    renderer.readRenderTargetPixels(sheet, 0, 0, width, height, dots);
    renderer.setRenderTarget(null);
    sheet.dispose();
    const copy = Object.assign(document.createElement('canvas'), { width, height });
    const pen = copy.getContext('2d')!;
    pen.putImageData(new ImageData(dots, width, height), 0, 0);
    // The graphics chip counts from the bottom.
    pen.globalCompositeOperation = 'copy';
    pen.setTransform(1, 0, 0, -1, 0, height);
    pen.drawImage(copy, 0, 0);
    return copy;
  }

  /** Draws the quick picture on the screen and keeps it. */
  private fetch(draw: () => void) {
    const { renderer, still, uniforms } = this;
    const { width, height } = this.fits();
    const [w, h, ratio] = [Math.round(width * this.share), Math.round(height * this.share), renderer.getPixelRatio()];
    uniforms.share.value = w / width;
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    draw();
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    // As three's copyFramebufferToTexture, but only what was drawn.
    const gl = renderer.getContext();
    renderer.initRenderTarget(still); // it can be new, or lost
    renderer.state.bindTexture(gl.TEXTURE_2D, (renderer.properties.get(still.texture) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
    renderer.state.unbindTexture();
    this.holds = true;
  }

  /** One of the shots, or a strip of it, out of sight. */
  private shoot(n: number, piece: number, pieces: number, draw: () => void) {
    const { renderer, camera, still, sum, uniforms, shot } = this;
    const { width, height } = this.fits();
    const [low, top] = strip(height, piece, pieces);
    for (const target of [still, sum]) {
      target.scissorTest = pieces > 1;
      target.scissor.set(0, low, width, top - low);
    }
    const view = camera.view!;
    const { offsetX, offsetY } = view;
    const [x, y] = beside(n);
    const [far, round] = [Math.sqrt(spread(n, 5)), n * 2.399963];
    const move = (dx: number, dy: number) => camera.setViewOffset(view.fullWidth, view.fullHeight, offsetX + dx, offsetY + dy, view.width, view.height);
    move((x * view.width) / width, (y * view.height) / height);
    shot.stray.value.set(Math.cos(round), Math.sin(round)).multiplyScalar(far);
    shot.crisp.value = FINE;
    this.holds = false;
    renderer.setRenderTarget(still);
    draw();
    renderer.setRenderTarget(null);
    shot.stray.value.set(0, 0);
    shot.crisp.value = 0;
    move(0, 0);
    uniforms.share.value = 1;
    this.merge(1 / (n + 1), 0, 1 - 1 / (n + 1));
    still.scissorTest = sum.scissorTest = false;
  }

  /** Brings `still` into `sum`: so much of it, and so much more, is added to what stays there. `weight`: how much of `sum` is on the screen, when it is about that. */
  private merge(much: number, more: number, stays: number, weight = 0) {
    const { uniforms, add } = this;
    uniforms.part.value.set(much, more, stays);
    uniforms.weight.value = weight;
    this.pass(add, this.sum);
  }

  /** The quick picture with what makes it sharper, on the screen. */
  private show() {
    const { uniforms } = this;
    uniforms.weight.value = soft(this.there);
    if (this.there) this.follow(uniforms.back.value);
    this.pass(this.lay, null);
    if (this.bare) this.over?.(this.deep ? this.still.depthTexture : null);
  }

  private pass(material: ShaderMaterial, to: WebGLRenderTarget | null) {
    const { renderer, plane } = this;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    plane.material = material;
    renderer.setRenderTarget(to);
    renderer.render(plane, this.flat);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }

  private readonly sight = () => sight.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

  /** From a place on the screen to where the same thing was when `sum` was made: as if all of it stood on one plane. */
  private follow(back: Matrix3) {
    const { x, y, z } = this.camera.getWorldDirection(ahead);
    // That is the front of the shelves; or, for who looks elsewhere, straight before the eye.
    if (z < -0.5) plane.identity();
    else plane.copy(this.camera.matrixWorld).setPosition(place.copy(this.camera.position).add({ x: x * this.far, y: y * this.far, z: z * this.far }));
    const e = shown.multiplyMatrices(this.sight(), plane).elements;
    back.set(e[0], e[4], e[12], e[1], e[5], e[13], e[3], e[7], e[15]).invert();
    const f = shown.multiplyMatrices(this.was, plane).elements;
    back.premultiply(before.set(f[0], f[4], f[12], f[1], f[5], f[13], f[3], f[7], f[15]));
  }

  private fits() {
    const { width, height } = this.renderer.domElement;
    if (this.still.width !== width || this.still.height !== height) {
      this.still.setSize(width, height);
      this.sum.setSize(width, height);
      this.uniforms.size.value.set(width, height);
      this.forget();
    }
    return { width, height };
  }

  dispose() {
    for (const thing of [this.still.depthTexture!, this.still, this.sum, this.means, this.plane.geometry, this.add, this.weigh, this.lay]) thing.dispose();
  }
}
