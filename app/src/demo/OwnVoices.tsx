/** One row to have the librarians in their own voices, which this phone makes itself. */
import { useEffect, useId, useSyncExternalStore } from 'react';
import { own } from './ownvoice';
import { ENOUGH, type State } from './ownvoice/own';

const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));

function line(state: State): string {
  switch (state.is) {
    case 'off': {
      if (!state.size) return 'Everybody sounds like themselves. This phone makes the voices, and they are here already.';
      const often = state.once ? 'once' : 'each time you open the app, because it can keep nothing here';
      return `${state.trouble ? `${state.trouble} ` : 'Everybody sounds like themselves. This phone makes the voices. '}To fetch: ${megabytes(state.size)} MB, ${often}.`;
    }
    case 'fetching':
      return `Fetching: ${Math.floor(state.done / 1e6)} of ${megabytes(state.size)} MB. You can go on in the meantime.`;
    case 'trying':
      return 'Getting ready, and trying whether this phone is quick enough…';
    case 'ready':
      return 'On. Everybody sounds like themselves. This phone makes the voices, only in English.';
    case 'slow':
      return `This phone is too slow for it. It made speech ${state.speed.toFixed(1)} times as fast as people talk, and that has to be ${ENOUGH} at least. The voices stay as they were.`;
    case 'impossible':
      return 'Not possible in this app. The voices stay as they were. It may work when you open the page in Chrome.';
    default:
      return '';
  }
}

export default function OwnVoices() {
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
        <span aria-live="polite">{line(state)}</span>
        {state.is === 'fetching' && <progress max={state.size} value={state.done} aria-label="Fetching the voices" />}
      </span>
      <input id={id} type="checkbox" role="switch" checked={on} disabled={state.is === 'impossible'} onChange={(e) => (e.target.checked ? void own.on() : own.off())} />
    </label>
  );
}
