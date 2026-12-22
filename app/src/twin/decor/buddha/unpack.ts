import { LinearMipmapLinearFilter, SRGBColorSpace, Texture } from 'three';

export const unpacked = (packed: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));

/** A picture that travels along inside the code (WebP in base64). Without `colour` it is relief. */
export async function pictured(packed: string, colour = true): Promise<Texture> {
  const bitmap = await createImageBitmap(new Blob([unpacked(packed)], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  if (colour) texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
