/** Small choices kept on this phone. Where a browser refuses storage they last until the app closes. */
const memory = new Map<string, string>();
let told: ((key: string, value: string | undefined) => void) | undefined;

export const keep = {
  get(key: string): string | undefined {
    try {
      return localStorage.getItem(key) ?? memory.get(key);
    } catch {
      return memory.get(key);
    }
  },
  set(key: string, value: string | undefined) {
    if (value === undefined) memory.delete(key);
    else memory.set(key, value);
    try {
      if (value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* private browsing, or a frame without storage */
    }
    told?.(key, value);
  },
  /** Also keep it somewhere else. What was kept there counts for what isn't known here; null: gone. */
  lend(there: Record<string, string>, tell: (key: string, value: string | undefined) => void) {
    for (const [key, value] of Object.entries(there)) if (keep.get(key) === undefined) memory.set(key, value);
    told = tell;
  },
};

/**
 * What comes from one person and isn't about this phone: what they told and asked, what the librarians noted and remember
 * of it, whom they lent to, and how far their round through the books is.
 */
const PERSONAL = ['taste', 'next', 'noted', 'talk', 'room', 'lens', 'talks', 'draft', 'looked', 'bonds', 'borrowers', 'put-off', 'dropped', 'tour'];
/** Under this name stands how many pages of older chats there are (lib/talks.ts). */
export const PAGES = 'talk-pages';
export const pagesIn = (count?: string) => Array.from({ length: Number.parseInt(count ?? '', 10) || 0 }, (_, n) => `talks-${n + 1}`);
export const pagesOf = () => pagesIn(keep.get(PAGES));
export const isPage = (key: string) => /^talks-\d+$/.test(key);

const forgetful = new Set<() => void>();
/** For whoever has some of that in memory: it has to go there first, or it would be kept again. */
export const onForgetPerson = (forget: () => void) => void forgetful.add(forget);

/** Nothing of that is left when they sign out or start again. The next person begins with a clean slate. */
export function forgetPerson() {
  forgetful.forEach((forget) => forget());
  for (const key of [...pagesOf(), PAGES, ...PERSONAL]) keep.set(key, undefined);
}
