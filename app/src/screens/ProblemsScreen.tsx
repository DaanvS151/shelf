/** What went wrong on this phone, as it is kept for repairs. */
import { useState } from 'react';
import { Empty, Section, TopBar } from '../components/Bits';
import { toast } from '../components/Toasts';
import { clear, log, useLog, useLogOn, type Line } from '../lib/diary';
import { inFull, isProblem, screenOf, told } from '../lib/problems';
import { capital, when } from '../lib/text';

const PREVIEW = import.meta.env.MODE === 'demo';
const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const FEW = 30;

const lastOf = (line: Line) => line.last ?? line.at;

export default function ProblemsScreen() {
  const lines = useLog();
  const on = useLogOn();
  const [busy, setBusy] = useState(false);
  const newest = [...lines].sort((a, b) => lastOf(b).localeCompare(lastOf(a)));
  const problems = newest.filter(isProblem);
  const empty = () => {
    setBusy(true);
    clear()
      .then(
        () => toast('The log is empty'),
        () => toast('The log can’t be cleared right now. Try again when you have a connection.', { bad: true }),
      )
      .finally(() => setBusy(false));
  };
  return (
    <main>
      <TopBar title="Problems on this phone" back="/more" />
      <div className="page">
        <label className="switch switch--first">
          <span>
            <b>Keep a log for repairs</b>
            It says what went wrong, when, on which screen, and on what kind of phone. It never has book titles, questions, answers, names, notes or photos in it.{' '}
            {PREVIEW ? 'Only you and whoever maintains this page can read it.' : 'Only you and whoever looks after the server at home can read it.'}
          </span>
          <input type="checkbox" role="switch" checked={on} onChange={(e) => (log.on = e.target.checked)} />
        </label>
        {problems.length ? (
          <Lines of={problems} />
        ) : (
          <Empty title="No problems">
            <p>{on ? 'If something goes wrong, you can see it here.' : 'The log is off, so nothing new is added.'}</p>
          </Empty>
        )}
        {newest.length > problems.length && (
          <details className="more more--tall">
            <summary>What else is in the log</summary>
            <Lines of={newest.filter((line) => !isProblem(line))} />
          </details>
        )}
        {newest.length > 0 && (
          <button type="button" className="button button--soft" disabled={busy} onClick={empty}>
            Clear
          </button>
        )}
      </div>
    </main>
  );
}

function Lines({ of: lines }: { of: Line[] }) {
  const [all, setAll] = useState(false);
  const days = new Map<string, Line[]>();
  for (const line of all ? lines : lines.slice(0, FEW)) {
    const day = capital(when(lastOf(line)));
    days.set(day, [...(days.get(day) ?? []), line]);
  }
  return (
    <>
      {[...days].map(([day, some]) => (
        <Section key={day} title={day}>
          <ul className="problems">
            {some.map((line) => (
              <li key={line.id}>
                <details>
                  <summary>
                    <b>{told(line)}</b>
                    <span>{[time.format(new Date(lastOf(line))), screenOf(line), line.n && `${line.n} times`].filter(Boolean).join(' · ')}</span>
                  </summary>
                  <dl>
                    {inFull(line).map(([name, is]) => (
                      <div key={name}>
                        <dt>{name}</dt>
                        <dd>{is}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      {!all && lines.length > FEW && (
        <button type="button" className="textlink" onClick={() => setAll(true)}>
          Show all {lines.length}
        </button>
      )}
    </>
  );
}
