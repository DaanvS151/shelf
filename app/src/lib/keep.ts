/** Small choices kept on this phone. Where a browser refuses storage they last until the app closes. */
const memory = new Map<string, string>();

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
  },
};
