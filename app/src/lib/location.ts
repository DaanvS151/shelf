import type { Bookcase, Compartment, HouseLayout, Photo, Placement, Room } from '../data/types';

export interface ResolvedLocation {
  room?: Room;
  bookcase?: Bookcase;
  compartment?: Compartment;
  photo?: Photo;
  overviewPhoto?: Photo;
}

export function resolveLocation(
  layout: HouseLayout,
  placement: Pick<Placement, 'compartmentId'> & { photoId?: string },
): ResolvedLocation {
  const compartment = layout.compartments.find((c) => c.id === placement.compartmentId);
  const bookcase = layout.bookcases.find((b) => b.id === compartment?.bookcaseId);
  const room = layout.rooms.find((r) => r.id === bookcase?.roomId);
  const photo = layout.photos.find((p) => p.id === (placement.photoId ?? compartment?.photoId));
  const overviewPhoto = layout.photos.find((p) => p.id === bookcase?.overviewPhotoId);
  return { room, bookcase, compartment, photo, overviewPhoto };
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "3rd from the top of the stack", "Bottom of the right-hand stack", "2nd from the left" */
export function positionLabel(p: Pick<Placement, 'arrangement' | 'index' | 'of' | 'group'>): string {
  if (p.arrangement === 'stack') {
    const stack = p.group ? `the ${p.group} stack` : 'the stack';
    if (p.index === 1) return `Top of ${stack}`;
    if (p.of && p.index === p.of) return `Bottom of ${stack}`;
    return `${ordinal(p.index)} from the top of ${stack}`;
  }
  const where = p.group ? ` (${p.group})` : '';
  if (p.index === 1) return `Far left, standing${where}`;
  return `${ordinal(p.index)} from the left, standing${where}`;
}

/** Short form for chips: "3rd ↓" / "2nd →" */
export function positionShort(p: Pick<Placement, 'arrangement' | 'index'>): string {
  return p.arrangement === 'stack' ? `${ordinal(p.index)} from top` : `${ordinal(p.index)} from left`;
}
