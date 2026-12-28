/**
 * What somebody was looking at when they went to the chat, where the library has no name for it: the books
 * in a photo, or a game of chess. It lasts as long as the page does.
 */
import type { Subject } from './subject';

let carried: Subject | undefined;
/** Takes it along. Gives the way to the chat about it. */
export function carry({ photo, ...subject }: Omit<Subject, 'key' | 'photo'> & { photo?: Blob }): string {
  const key = `here:${Date.now().toString(36)}`;
  if (carried?.photo) URL.revokeObjectURL(carried.photo.url);
  carried = { ...subject, key, ...(photo && { photo: { url: URL.createObjectURL(photo), blob: photo } }) };
  return chatAbout(key);
}
let more: { key: string; text: string } | undefined;
/** What only this screen knows about something the library does have a name for. */
export const alongWith = (key: string | undefined, text: string) => void (more = key ? { key, text } : undefined);
export const goingWith = (key?: string) => (key && more?.key === key ? more.text : undefined);

export const inHand = (key: string) => (carried?.key === key ? carried : undefined);
export const chatAbout = (about?: string) => (about ? `/ask?about=${encodeURIComponent(about)}` : '/ask');
