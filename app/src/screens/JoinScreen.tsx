/** Signing in: a link from the owner, once per phone. */
import { useState } from 'react';
import { api } from '../api';
import { sync } from '../data/store';
import { go } from '../lib/router';

/** A name people recognise in the list of phones. */
function deviceName(): string {
  const agent = navigator.userAgent;
  const model = /Android [\d.]+; ([^;)]+)/.exec(agent)?.[1];
  if (model && model !== 'K') return model;
  if (/Android/.test(agent)) return 'Android phone';
  if (/iPhone/.test(agent)) return 'iPhone';
  if (/iPad/.test(agent)) return 'iPad';
  return /Windows/.test(agent) ? 'Windows computer' : /Mac/.test(agent) ? 'Mac' : 'Computer';
}

export function JoinScreen({ link }: { link: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [name, setName] = useState(deviceName);
  const join = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await api.join(link, name.trim() || deviceName());
      await sync();
      go('/', { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Door title="Come in">
      <p>This link signs in this phone, once. After that the library is always here, also without a connection.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void join();
        }}
      >
        <label className="stack stack--tight">
          Name of this phone
          <input id="device" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </label>
        {error && <p className="is-bad">{error}</p>}
        <button className="button" disabled={busy || !link}>
          {busy ? 'One moment' : 'Open the library'}
        </button>
      </form>
    </Door>
  );
}

export function WelcomeScreen() {
  const [link, setLink] = useState('');
  const token = link.includes('#') ? link.slice(link.indexOf('#') + 1).trim() : link.trim();
  return (
    <Door title="Shelf">
      <p>
        This library is private. Ask the owner for a link: on their phone, More, then People and phones. Scan the code
        with your camera, or paste the link here.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          go(`/join#${token}`);
        }}
      >
        <input id="link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link" aria-label="Link" autoComplete="off" />
        <button className="button" disabled={token.length < 10}>
          Continue
        </button>
      </form>
    </Door>
  );
}

function Door({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="door wall">
      <div>
        <h1>{title}</h1>
        {children}
      </div>
      <div className="door__shelf" aria-hidden>
        {['#7a2e2b/150/34', '#c7b98f/128/22', '#22342e/160/40', '#b9552c/140/26', '#e6e1d3/118/18', '#33475f/152/30', '#6d5a36/134/24', '#8a1f2b/158/36'].map((book) => {
          const [background, height, width] = book.split('/');
          return <span key={book} style={{ background, height: Number(height), width: Number(width) }} />;
        })}
      </div>
    </main>
  );
}
