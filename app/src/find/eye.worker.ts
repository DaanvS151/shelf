import { Work, type ToEye } from './work';

const work = new Work();
self.onmessage = ({ data }: MessageEvent<ToEye>) => {
  const seen = work.do(data);
  self.postMessage(seen ?? data.do);
};
