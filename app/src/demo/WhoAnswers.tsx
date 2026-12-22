/** Only in the preview: whose model speaks for the librarians, and how to give them their own. */
import { useEffect, useState } from 'react';
import { Section } from '../components/Bits';
import { CopyLine } from '../components/CopyLine';
import { ADDRESS, CONNECTOR, PLACE, link, type Link } from './openrouter';

export default function WhoAnswers() {
  const [now, setNow] = useState<Link>();
  useEffect(() => {
    let gone = false;
    const look = () => document.visibilityState === 'visible' && void link().then((l) => !gone && setNow(l));
    look();
    // They come back here after connecting it.
    document.addEventListener('visibilitychange', look);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return now ? <Section title="Who answers"><Answers now={now} /></Section> : null;
}

export function Answers({ now }: { now: Link }) {
  return (
    <div className="answers stack">
      {now === 'ready' && (
        <p>
          <b>OpenRouter.</b> The librarians think with Muse Ember, as they will at home, and your OpenRouter credit pays for it. Claude looks at the photos.
        </p>
      )}
      {now === 'lapsed' && (
        <p>
          <b>Claude, for now.</b> OpenRouter wants you to sign in again, as it does every week. On claude.ai, open Customize, then Connectors, tap {CONNECTOR} and choose Connect.
        </p>
      )}
      {now === 'none' && (
        <>
          <p>
            <b>Claude, for now.</b> You can also let them think with Muse Ember through OpenRouter, as they will at home.
          </p>
          <details>
            <summary>Connect OpenRouter</summary>
            <ol>
              <li>
                Open this page in Chrome, not in the Claude app.
                <CopyLine label="Page" text={PLACE} />
              </li>
              <li>Tap + and choose Add custom connector. In a team account only an owner can do this.</li>
              <li>
                Give it exactly this name and address, and leave the rest empty.
                <CopyLine label="Name" text={CONNECTOR} />
                <CopyLine label="Address" text={ADDRESS} />
              </li>
              <li>Tap Connect and sign in. OpenRouter asks for a spending limit there; 2 dollars lasts a long time.</li>
              <li>Come back here and ask something. The first time, claude.ai asks whether Shelf may use it.</li>
            </ol>
          </details>
        </>
      )}
    </div>
  );
}
