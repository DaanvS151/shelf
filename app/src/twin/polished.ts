/**
 * A polished floor: it shows the room upside down, as glazed tiles do.
 *
 * The scene is drawn a second time, small, by a camera that hangs as far under the floor as the
 * real one is above it. The floor looks that picture up where it is itself on the screen
 * (`MIRRORED` in room.ts).
 */
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget, type Object3D, type Scene, type ShaderMaterial, type WebGLRenderer } from 'three';

const WIDE = 384; // pixels: it is seen softly, so more would be lost

export class Polished {
  private readonly target = new WebGLRenderTarget(WIDE, WIDE, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  private readonly below = new PerspectiveCamera();
  private readonly uniforms: ShaderMaterial['uniforms'];
  ready = false;
  private gone = false;

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly floor: Object3D & { material: ShaderMaterial }, camera: PerspectiveCamera, wake: () => void) {
    this.uniforms = floor.material.uniforms;
    // Everything is drawn in another way for this, and preparing that takes a moment. The room doesn't wait for it.
    renderer.setRenderTarget(this.target);
    const work = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    void work.then(() => {
      if (this.gone) return;
      this.ready = true;
      wake();
    });
  }

  /** Draws what the floor shows, for this camera. */
  draw(camera: PerspectiveCamera) {
    if (!this.ready || !sees(camera)) return;
    const { renderer, below, target, uniforms, floor } = this;
    const high = Math.round(WIDE / camera.aspect);
    if (target.height !== high) target.setSize(WIDE, high);
    // Mirrored in the floor: from below it looks up where the other looks down.
    const ahead = camera.getWorldDirection(new Vector3());
    below.position.copy(camera.position).setY(-camera.position.y);
    below.up.set(0, 1, 0);
    below.lookAt(below.position.x + ahead.x, below.position.y - ahead.y, below.position.z + ahead.z);
    below.updateMatrixWorld();
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.projectionMatrix.elements[9] *= -1; // a view that is shifted up shows more of what lies low here
    below.projectionMatrixInverse.copy(below.projectionMatrix).invert();
    (uniforms.toMirror.value as Matrix4).set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    floor.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, below);
    renderer.setRenderTarget(null);
    floor.visible = true;
    uniforms.mirrored.value = target.texture;
    uniforms.mirrors.value = 1;
  }

  dispose() {
    this.gone = true;
    this.uniforms.mirrors.value = 0;
    this.target.dispose();
  }
}

/** Whether the bottom of the screen looks down on the floor of the room. */
function sees(camera: PerspectiveCamera): boolean {
  const low = new Vector3(0, -1, 0.5).unproject(camera).sub(camera.position);
  return low.y < 0 && camera.position.y / -low.y < camera.position.z / Math.max(0.001, -low.z) + 0.3;
}
