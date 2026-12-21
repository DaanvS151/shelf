import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Box, Photo } from '../data/types';
import { PhotoHighlight } from './PhotoHighlight';

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
}

/** Full-screen photo viewer, opened from a spine crop or the "where is it" card. */
export function Inspector({
  photo,
  box,
  angle,
  title,
  subtitle,
  onClose,
}: {
  photo: Photo;
  box: Box;
  angle?: number;
  title: string;
  subtitle: string;
  onClose: () => void;
}) {
  const [zoomed, setZoomed] = useState(true);
  useEscape(onClose);
  return createPortal(
    <div className="inspector" role="dialog" aria-modal="true" aria-label={title}>
      <div className="inspector__bar">
        <button className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
        <div className="inspector__title">
          <strong>{title}</strong>
          {subtitle}
        </div>
        <button className="icon-btn" onClick={() => setZoomed((z) => !z)} aria-label={zoomed ? 'Show whole photo' : 'Zoom to spine'}>
          {zoomed ? <ZoomOut size={20} /> : <ZoomIn size={20} />}
        </button>
      </div>
      <PhotoHighlight photo={photo} box={box} angle={angle} zoomed={zoomed} onZoomedChange={setZoomed} fill dim={0.5} alt={title} priority />
      <div className="inspector__hint">Double-tap to zoom · drag and pinch when zoomed</div>
    </div>,
    document.body,
  );
}

export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="sheet__grip" />
        {children}
      </div>
    </>,
    document.body,
  );
}

export function Toast({ children, action, onAction, onDone, ms = 4500 }: { children: ReactNode; action?: string; onAction?: () => void; onDone: () => void; ms?: number }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const t = setTimeout(() => done.current(), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return (
    <div className="toast" role="status">
      <span className="toast__text">{children}</span>
      {action && (
        <button className="btn btn--quiet" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}
