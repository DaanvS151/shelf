/** Pictures for the graphics chip. */
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { bytes } from '../api';

export async function picture(url: string, { colour = false, repeat = false, signal }: { colour?: boolean; repeat?: boolean; signal?: AbortSignal } = {}): Promise<Texture> {
  // Decoded off the main thread, so nothing stutters while it loads.
  const bitmap = await createImageBitmap(await bytes(url, signal), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  // A picture of light is only ever looked at from as close as it was made: it needs no smaller ones of itself.
  texture.generateMipmaps = colour || repeat;
  texture.minFilter = texture.generateMipmaps ? LinearMipmapLinearFilter : LinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = colour || repeat ? 8 : 1;
  if (colour) texture.colorSpace = SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
