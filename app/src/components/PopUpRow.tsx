/** The way from a book to what stands up between its pages (screens/PopUpScreen.tsx). */
import { ChevronRight } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import type { Id } from '../data/types';
import { ahead } from '../lib/parts';
import { loadPopUp, useHasPopUp } from '../lib/popup';
import { Link } from './Bits';

/** An open book with hills and a moon standing in it, for next to the other signs. */
export const PopUpSign = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 21.5 2.5 18.5v-4l3 .9M12 21.5l9.5-3v-4l-3 .9M12 21.5v-4" />
    <path d="M5 16.5 9.5 9l3 4.5 2-3 4.5 6-7 2z" />
    <circle cx="16.5" cy="4.5" r="2" />
  </svg>
);

/** The same way in a row of buttons: only where there is a pop-up. */
export function PopUpLink({ work, className, label, children }: { work: Id; className: string; label?: string; children: ReactNode }) {
  return useHasPopUp(work) ? (
    <Link to={`/popup/${work}`} className={className} aria-label={label}>
      {children}
    </Link>
  ) : null;
}

export function PopUpRow({ work }: { work: Id }) {
  const has = useHasPopUp(work);
  useEffect(() => {
    const soon = setTimeout(() => ahead(loadPopUp), 1500);
    return () => clearTimeout(soon);
  }, []);
  if (has === false) return <p className="hint">There is no pop-up of this book yet.</p>;
  return (
    <Link to={`/popup/${work}`} className="poprow">
      <svg viewBox="0 0 96 64" aria-hidden>
        <path d="M22 44V21Q48 2 74 21V44Z" fill="#2b3566" />
        <circle cx="61" cy="20" r="6" fill="#ffe9b0" />
        <g fill="#ffe9b0">
          <circle cx="34" cy="21" r="1" />
          <circle cx="43" cy="15" r="1.2" />
          <circle cx="49" cy="23" r="0.9" />
        </g>
        <path d="M20 47 32 30l7 8 9-13 11 14 6-6 11 14Z" fill="#6d8bb0" />
        <path d="M17 51 27 38l5 7 4-10 5 11 7 1 8-9 6 8 5-13 5 13 7 5Z" fill="#2f6b5a" />
        <path d="M48 61 6 53l10-13 5 1v6l27 6 27-6v-6l5-1 10 13Z" fill="#f4e8cf" />
        <path d="M48 61V53" stroke="#c9b48c" strokeWidth="1.2" />
      </svg>
      <span>
        <b>Open as a pop-up book</b>
        <small>Three scenes, no spoilers</small>
      </span>
      <ChevronRight aria-hidden />
    </Link>
  );
}
