/**
 * Whether this app lets a page do the work, tried and not guessed: nobody can say beforehand what the Claude app allows. A
 * worker from a file of the page goes by the rules for that file; one that is made on the spot goes by those of the page.
 */
import address from './worker.ts?worker&url';
import type { FromWorker, ToWorker } from './worker';

export interface Maker {
  send: (what: ToWorker, give?: Transferable[]) => void;
  /** Whoever wants to know what it answers. */
  hears: (what: FromWorker) => void;
  end: () => void;
}

export interface Can {
  maker?: Maker;
  /** The quick instructions are there. */
  quick: boolean;
  worker: 'file' | 'blob' | 'no';
  /** "yes", or the name of what went wrong and what it said. */
  wasm: string;
}

const PATIENCE = 15_000;

function start(url: string): Promise<{ maker: Maker; wasm: string; quick: boolean }> {
  return new Promise((done, fail) => {
    const worker = new Worker(url);
    const late = setTimeout(() => (worker.terminate(), fail(new Error('no answer'))), PATIENCE);
    const maker: Maker = {
      send: (what, give = []) => worker.postMessage(what, give),
      hears: (what) => {
        clearTimeout(late);
        if (what.did === 'try') done({ maker, wasm: what.wasm, quick: what.quick });
      },
      end: () => worker.terminate(),
    };
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => maker.hears(data);
    worker.onerror = (event) => {
      event.preventDefault();
      clearTimeout(late);
      maker.hears({ did: 'fail', name: 'Error', message: event.message || 'the worker stopped' });
      fail(new Error(event.message || 'it did not start'));
    };
    maker.send({ do: 'try' });
  });
}

const ENOUGH = 4; // cores: the page, the one who thinks, the mouth, and one for the phone itself

/** The one who thinks what comes next is given a mouth, so that both can go on at the same time. */
function withMouth(maker: Maker, url: string): Maker {
  if ((navigator.hardwareConcurrency ?? 1) < ENOUGH) return maker;
  const mouth = new Worker(url);
  const { port1, port2 } = new MessageChannel();
  const both: Maker = {
    send(what, give = []) {
      // What both need is copied for the mouth, before the other takes it away.
      if (what.do === 'begin') {
        mouth.postMessage({ ...what, line: port1, mouth: true } satisfies ToWorker, [port1]);
        return maker.send({ ...what, line: port2 }, [...give, port2]);
      }
      if (what.do === 'stop' || (what.do === 'part' && what.sound)) mouth.postMessage(what);
      maker.send(what, give);
    },
    hears: () => {},
    end: () => (maker.end(), mouth.terminate()),
  };
  maker.hears = (what) => both.hears(what);
  mouth.onmessage = ({ data }: MessageEvent<FromWorker>) => void ((data.did === 'sound' || data.did === 'say' || data.did === 'fail') && both.hears(data));
  mouth.onerror = (event) => (event.preventDefault(), both.hears({ did: 'fail', name: 'Error', message: event.message || 'the mouth stopped' }));
  return both;
}

const onTheSpot = async () => URL.createObjectURL(new Blob([await (await fetch(address)).text()], { type: 'text/javascript' }));

export async function can(): Promise<Can> {
  let [wasm, worker]: [string, Can['worker']] = ['', 'no'];
  for (const [way, make] of [['file', async () => address] as const, ['blob', onTheSpot] as const]) {
    try {
      const url = await make();
      const { maker, ...found } = await start(url);
      if (found.wasm === 'yes') return { maker: withMouth(maker, url), worker: way, ...found };
      maker.end();
      [wasm, worker] = [found.wasm, way];
    } catch (error) {
      wasm ||= `no worker: ${(error as Error).name} ${(error as Error).message}`.slice(0, 160);
    }
  }
  return { worker, wasm, quick: false };
}

/** Whether there is a graphics chip that could do the work instead: not used, only told. */
export async function gpu(): Promise<string> {
  const { gpu } = navigator as { gpu?: { requestAdapter: () => Promise<{ info?: { vendor?: string; architecture?: string } } | null> } };
  try {
    const found = await gpu?.requestAdapter();
    return found ? `${found.info?.vendor ?? ''} ${found.info?.architecture ?? ''}`.trim() || 'yes' : 'no';
  } catch (error) {
    return (error as Error).name;
  }
}

export function browser(): string {
  const { userAgent } = navigator;
  const name = /(?:Firefox|Edg|SamsungBrowser)\/[\d.]+/.exec(userAgent)?.[0] ?? /Chrome\/[\d.]+/.exec(userAgent)?.[0] ?? /Version\/[\d.]+/.exec(userAgent)?.[0] ?? 'another';
  return [name, /; wv\)/.test(userAgent) && 'in an app', 'brave' in navigator && 'Brave', /Android/.test(userAgent) && 'Android'].filter(Boolean).join(', ');
}
