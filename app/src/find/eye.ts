/** The one who looks. It sits beside the page, so the picture of the camera never waits for it; where that is refused, on the page. */
import address from './eye.worker.ts?worker&url';
import type { Front } from './finder';
import type { Grey } from './picture';
import type { Seen, ToEye, Wanted } from './work';

const PATIENCE = 8000; // ms, for the first answer

export class Eye {
  private worker?: Worker;
  private here?: { do: (what: ToEye) => Seen | undefined };
  private asked = new Map<number, (seen: Seen) => void>();
  private n = 0;
  private ready: Promise<void>;
  /** The bookcases it knows. */
  readonly knows = new Set<string>();

  constructor() {
    this.ready = this.begin();
  }

  private async begin() {
    const onTheSpot = async () => URL.createObjectURL(new Blob([await (await fetch(address)).text()], { type: 'text/javascript' }));
    for (const make of [async () => address, onTheSpot]) {
      try {
        const worker = new Worker(await make(), { type: 'module' });
        await new Promise<void>((done, fail) => {
          const late = setTimeout(() => fail(new Error('no answer')), PATIENCE);
          worker.onmessage = () => (clearTimeout(late), done());
          worker.onerror = (event) => (event.preventDefault(), clearTimeout(late), worker.terminate(), fail(new Error(event.message)));
          worker.postMessage({ do: 'forget' } satisfies ToEye);
        });
        worker.onmessage = ({ data }: MessageEvent<Seen | string>) => typeof data !== 'string' && this.answer(data);
        this.worker = worker;
        return;
      } catch {
        // the other way
      }
    }
    this.here = new (await import('./work')).Work();
  }

  private answer(seen: Seen) {
    this.asked.get(seen.n)?.(seen);
    this.asked.delete(seen.n);
  }

  private async tell(what: ToEye, give: Transferable[] = []) {
    await this.ready;
    if (this.worker) return this.worker.postMessage(what, give);
    const seen = this.here!.do(what);
    if (seen) this.answer(seen);
  }

  async learn(front: Front) {
    if (this.knows.has(front.id)) return;
    this.knows.add(front.id);
    await this.tell({ do: 'learn', front }, [front.picture.data.buffer as ArrayBuffer]);
  }

  want(wanted: Wanted) {
    void this.tell({ do: 'want', wanted });
  }

  forget() {
    void this.tell({ do: 'forget' });
  }

  see(picture: ImageBitmap | Grey): Promise<Seen> {
    const n = ++this.n;
    return new Promise((done) => {
      this.asked.set(n, done);
      void this.tell({ do: 'see', n, picture }, 'data' in picture ? [] : [picture]);
    });
  }

  leave() {
    this.worker?.terminate();
    this.worker = undefined;
  }
}
