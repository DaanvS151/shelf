/** The phone's own copy, in IndexedDB. Without it (private browsing) the app still works online. */

let opening: Promise<IDBDatabase | null> | undefined;

function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open('shelf', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('kept');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    const request = work(db.transaction('kept', mode).objectStore('kept'));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(undefined);
  });
}

export const local = {
  get: <T>(key: string) => run<T>('readonly', (s) => s.get(key) as IDBRequest<T>),
  set: (key: string, value: unknown) => run('readwrite', (s) => s.put(value, key)),
  remove: (key: string) => run('readwrite', (s) => s.delete(key)),
  /** Everything whose key begins like this, in the order of the keys. */
  all: async <T>(start: string) => (await run<T[]>('readonly', (s) => s.getAll(IDBKeyRange.bound(start, `${start}\uffff`)) as IDBRequest<T[]>)) ?? [],
  clear: () => run('readwrite', (s) => s.clear()),
};
