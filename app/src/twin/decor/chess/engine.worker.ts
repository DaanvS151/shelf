import { think, type Question } from './think';

addEventListener('message', ({ data }: MessageEvent<Question>) => postMessage(think(data)));
