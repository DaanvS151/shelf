/** Is what somebody picked in the catalogue a book we know? */
import { sameBook } from '../demo/match';

interface Named {
  title: string;
  subtitle?: string;
  authors?: string[];
}

export const isSame = (picked: Named, known: Named) => sameBook({ title: picked.title, authors: picked.authors ?? [] }, known.title, known.authors ?? [], known.subtitle) >= 0.86;
