/** The files that a phone's camera app or its photos hand over. */
import { toast } from '../components/Toasts';

const HEIC = "This phone saves photos as HEIC, which can't be opened here. In the camera's settings, choose JPEG.";
const NOTHING = "That photo couldn't be read. Take it again, or choose another one.";

export const isHeic = (file: Blob) => /\bhei[cf]\b/i.test(`${file.type} ${(file as File).name}`);

/** Whether this browser can open it. */
export async function opens(photo: Blob): Promise<boolean> {
  try {
    (await createImageBitmap(photo)).close();
    return true;
  } catch {
    return false;
  }
}

/**
 * The photos among these files; of the others it says what is wrong. Their contents are read right
 * away: a phone only lends them, and may have taken them back by the time they are sent.
 */
export async function photosIn(files: File[], heicToo = false): Promise<File[]> {
  const photos: File[] = [];
  const troubles = new Set<string>();
  for (const file of files) {
    const contents = await file.arrayBuffer().catch(() => undefined);
    if (!contents?.byteLength) troubles.add(NOTHING);
    else if (!heicToo && isHeic(file) && !(await opens(file))) troubles.add(HEIC);
    else photos.push(new File([contents], file.name, { type: file.type }));
  }
  for (const trouble of troubles) toast(trouble, { bad: true });
  return photos;
}
