import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { start } from './data/store';
import { keep } from './lib/keep';
import './styles/base.css';
import './styles/screens.css';
import './styles/tools.css';
import './styles/people.css';
import './styles/twin.css';

const theme = keep.get('theme');
if (theme) document.documentElement.dataset.theme = theme;

void start();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.MODE === 'demo') void import('./demo/voice').then(({ lendVoice }) => lendVoice());
if (import.meta.env.PROD && import.meta.env.MODE !== 'demo') {
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
}
