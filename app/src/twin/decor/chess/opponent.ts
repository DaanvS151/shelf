/** Whoever has Black. It thinks beside the page, so nothing on the screen waits; where a browser refuses that, on the page itself. */
import type { Square } from './games';
import type { Question } from './think';

type Answer = [Square, Square];
const PATIENCE = 6000;

export class Opponent {
  private worker?: Worker;
  private refused = typeof Worker === 'undefined';

  async answer(question: Question): Promise<Answer> {
    if (!this.refused) {
      try {
        return await this.beside(question);
      } catch {
        this.refused = true;
        this.leave();
      }
    }
    return (await import('./think')).think(question);
  }

  private beside(question: Question): Promise<Answer> {
    const worker = (this.worker ??= new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' }));
    return new Promise((done, fail) => {
      const late = setTimeout(() => fail(new Error('no answer')), PATIENCE);
      worker.onmessage = ({ data }: MessageEvent<Answer>) => (clearTimeout(late), done(data));
      worker.onerror = (event) => (event.preventDefault(), clearTimeout(late), fail(new Error(event.message)));
      worker.postMessage(question);
    });
  }

  leave() {
    this.worker?.terminate();
    this.worker = undefined;
  }
}
