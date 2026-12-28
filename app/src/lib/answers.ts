/** What somebody says about spines without a name: shown at once, sent one after another, and taken back with Undo. */
import { useEffect, useRef, useState } from 'react';
import { Offline } from '../api';
import { toast } from '../components/Toasts';
import { caughtUp, change, sync } from '../data/store';
import type { Id } from '../data/types';
import { tick } from './hooks';
import { drop, type Step } from './round';

/** `more`: whether there is something left to answer after these steps. */
export function useAnswers(more: (steps: Step[]) => boolean) {
  /** What was done with them, the last one at the end: that is what is taken back first. */
  const [steps, setSteps] = useState<Step[]>([]);
  const settled = steps.filter((s) => !s.later);
  const answered = settled.flatMap((s) => [s.id, ...(s.with ?? [])]);

  // The library is fetched again once the answers stop coming.
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sending = useRef<Promise<unknown>>(Promise.resolve()); // one after another, or an Undo could be there before its answer
  const fetchAgain = useRef(() => void sending.current.then(sync));
  const goesOn = more(steps);
  useEffect(() => {
    if (!settled.length) return;
    clearTimeout(waiting.current);
    waiting.current = setTimeout(fetchAgain.current, goesOn ? 2500 : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps, goesOn]);
  useEffect(() => fetchAgain.current, []);

  /** One answer, or those of a whole set: they are taken back together. `dropped`: they don't know either. */
  const settle = (said: string, answers: [Id, () => Promise<unknown>][], dropped = false) => {
    tick();
    if (dropped) drop(answers[0][0]);
    const sent: Id[] = [];
    const undo = () => {
      if (!back()) return;
      sending.current = sending.current.then(async () => {
        for (const id of sent.reverse()) await change({ kind: 'reopen', item: id });
      });
    };
    let step: Step = { id: answers[0][0], with: answers.slice(1).map(([id]) => id), undo };
    let given = true;
    /** It is the next question again. */
    const back = () => {
      const was = given;
      given = false;
      if (dropped) drop(answers[0][0], true);
      setSteps((all) => all.filter((s) => s !== step));
      hush();
      return was;
    };
    setSteps((all) => [...all, step]);
    const hush = toast(said, { action: { label: 'Undo', run: step.undo } });
    const send = async () => {
      if (!(await caughtUp())) throw new Offline(); // the answer before this one is still to be taken back
      for (const [id, answer] of answers) {
        await answer();
        sent.push(id);
      }
    };
    sending.current = sending.current.then(send).catch((error) => {
      if (sent.length) {
        // What did arrive of a set stays done.
        const part: Step = { ...step, id: sent[0], with: sent.slice(1) };
        setSteps((all) => all.map((s) => (s === step ? part : s)));
        step = part;
      } else back();
      toast(error instanceof Offline ? 'No connection. What is not saved is back in the list.' : (error as Error).message, { bad: true });
    });
  };
  return { steps, setSteps, settled, answered, settle };
}
