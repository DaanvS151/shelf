import { Work, type ToEye } from './work';

// Said at once, so that it is done on the page instead (eye.ts), and not at the first picture.
if (typeof OffscreenCanvas === 'undefined') throw new Error('no canvas beside the page');

const work = new Work();
self.onmessage = ({ data }: MessageEvent<ToEye>) => {
  const seen = work.do(data);
  self.postMessage(seen ?? data.do);
};
