import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Guard } from './components/Guard';
import { toast } from './components/Toasts';
import { start } from './data/store';
import { dress } from './lib/look';
import { guardZoom } from './lib/pinch';
import { guardTaps } from './lib/taps';
import { address, parse } from './lib/router';
import { watch } from './lib/watch';
import './styles/base.css';
import './styles/screens.css';
import './styles/tools.css';
import './styles/people.css';
import './styles/twin.css';
import './styles/slips.css';
import './styles/taste.css';
import './styles/whatnext.css';
import './styles/popup.css';
import './styles/looks/study.css';
import './styles/looks/lamplight.css';
import './styles/looks/garden.css';
import './styles/looks/paper.css';
import './styles/looks/karoo.css';
import './styles/looks/simple.css';

watch(() => parse(address()).name);
dress();

guardTaps();
guardZoom();
void start();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Guard whole>
      <App />
    </Guard>
  </StrictMode>,
);

if (import.meta.env.MODE === 'demo') void import('./demo/voice').then(({ lendVoice }) => lendVoice());
// Where the log of problems is kept. It is only there for repairs, so without it the app is fine.
if (import.meta.env.MODE === 'demo') import('./demo/log').then(({ keepWithAccount }) => keepWithAccount()).catch(() => undefined);
else import('./data/log').then(({ keepAtHome }) => keepAtHome()).catch(() => undefined);
if (import.meta.env.PROD && import.meta.env.MODE !== 'demo') {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh: () => toast('There is a new version of Shelf', { action: { label: 'Use it', run: () => void update(true) } }),
      // An installed app stays open for days, and only a fresh start looks for a new version by itself.
      onRegisteredSW: (_url, worker) => document.addEventListener('visibilitychange', () => !document.hidden && void worker?.update().catch(() => undefined)),
    });
  });
}
