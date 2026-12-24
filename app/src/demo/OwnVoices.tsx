/** One row to have the librarians in their own voices, which this phone makes itself. */
import { useEffect, useId, useSyncExternalStore } from 'react';
import { own } from './ownvoice';
import type { State } from './ownvoice/own';

const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));

function line(state: State, plays?: boolean): string {
  switch (state.is) {
    case 'off': {
      const what = state.trouble ?? `Everybody sounds like themselves. Your phone makes the voices itself.${plays ? ' Tap a play button above to hear them.' : ''}`;
      if (!state.size) return `${what} They are on your phone already.`;
      return `${what} Downloads ${megabytes(state.size)} MB ${state.once ? 'once' : 'each time you open the app, because it can keep nothing here'}: use Wi-Fi.`;
    }
    case 'fetching':
      return `Downloading: ${Math.floor(state.done / 1e6)} of ${megabytes(state.size)} MB. You can use the app meanwhile.`;
    case 'trying':
      return 'Testing whether your phone is fast enough…';
    case 'ready':
      return 'On. Everybody sounds like themselves, in English. Afrikaans keeps the usual voice.';
    case 'slow':
      return 'Your phone is too slow for this, so you hear the usual voices.';
    case 'impossible':
      return 'This app doesn’t allow it, so you hear the usual voices. It may work in Chrome.';
    default:
      return '';
  }
}

export default function OwnVoices({ plays }: { /** There are portraits here with a play button. */ plays?: boolean }) {
  const state = useSyncExternalStore(own.subscribe, own.now);
  const id = useId();
  useEffect(() => void own.look(), []);
  if (state.is === 'absent') return null;
  const on = state.is === 'fetching' || state.is === 'trying' || state.is === 'ready';
  return (
    // Without its name the label would mean the bar, which comes first.
    <label className="switch own-voices" htmlFor={id}>
      <span>
        <b>Their own voices</b>
        <span aria-live="polite">{line(state, plays)}</span>
        {state.is === 'fetching' && <progress max={state.size} value={state.done} aria-label="Downloading the voices" />}
      </span>
      <input id={id} type="checkbox" role="switch" checked={on} disabled={state.is === 'impossible'} onChange={(e) => (e.target.checked ? void own.on() : own.off())} />
    </label>
  );
}
