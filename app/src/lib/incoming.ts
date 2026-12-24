/** A sound that is still being made: what has come of it can be heard while the rest comes in. */
const KIND = 'audio/mpeg';

/** Not every phone can do that. There a sound has to be whole before it is heard. */
export const canFollow = () => 'MediaSource' in window && MediaSource.isTypeSupported(KIND);

export class Incoming {
  private readonly pieces: Uint8Array<ArrayBuffer>[] = [];
  private over = false;
  private more = () => {};
  /** Whether there is something to hear. Known as soon as it can begin. */
  readonly ready: Promise<boolean>;

  constructor(answer: Promise<Response>) {
    this.ready = new Promise((ready) => {
      void this.take(answer, ready);
    });
  }

  private async take(answer: Promise<Response>, ready: (is: boolean) => void) {
    const follows = canFollow();
    let whole = false;
    try {
      const from = (await answer).body!.getReader();
      for (let next = await from.read(); !next.done; next = await from.read()) {
        this.pieces.push(next.value);
        this.more();
        if (follows) ready(true);
      }
      whole = true;
    } catch {
      /* what has been heard was heard; what hasn't begun is for somebody else */
    }
    this.over = true;
    this.more();
    ready(whole && this.pieces.length > 0);
  }

  /** What an Audio element can play. */
  address(): string {
    if (!canFollow()) return URL.createObjectURL(new Blob(this.pieces, { type: KIND }));
    const source = new MediaSource();
    source.addEventListener('sourceopen', () => {
      const buffer = source.addSourceBuffer(KIND);
      this.more = () => {
        if (buffer.updating || source.readyState !== 'open') return;
        const next = this.pieces.shift();
        if (next) buffer.appendBuffer(next);
        else if (this.over) source.endOfStream();
      };
      buffer.addEventListener('updateend', this.more);
      this.more();
    }, { once: true });
    return URL.createObjectURL(source);
  }
}
