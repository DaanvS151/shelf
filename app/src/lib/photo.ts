/** Photos on their way to the server: no larger than it needs, the right way up. */

export async function shrink(photo: Blob, longest = 1600, quality = 0.86): Promise<Blob> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(photo, { imageOrientation: 'from-image' });
  } catch {
    return photo; // a format this browser can't open; the server may
  }
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  if (scale === 1 && photo.type === 'image/jpeg' && photo.size < 900_000) {
    picture.close();
    return photo;
  }
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return await new Promise<Blob>((done) => canvas.toBlob((small) => done(small ?? photo), 'image/jpeg', quality));
}

/** How a picture of w × h sits in a frame it covers completely (CSS object-fit: cover). */
export function cover(w: number, h: number, W: number, H: number) {
  const scale = Math.max(W / w, H / h);
  return { scale, x: (W - w * scale) / 2, y: (H - h * scale) / 2 };
}
