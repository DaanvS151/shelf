import type { CSSProperties } from 'react';
import type { CoverStyle } from '../data/types';

type Size = 'xs' | 'sm' | 'md' | 'lg';

/**
 * Typographic placeholder cover. Colours are picked to echo the real spine so
 * the list still "looks like" the shelf. Real covers (e.g. Open Library) can
 * replace this later behind the same component.
 */
export function CoverArt({
  title,
  authors,
  cover,
  size = 'sm',
  object = false,
  style,
}: {
  title: string;
  authors: string[];
  cover: CoverStyle;
  size?: Size;
  object?: boolean;
  style?: CSSProperties;
}) {
  const vars = {
    '--bg': cover.bg,
    '--fg': cover.fg,
    '--accent': cover.accent ?? cover.fg,
    ...style,
  } as CSSProperties;
  const showText = size === 'md' || size === 'lg';
  return (
    <div className={`cover cover--${size}${object ? ' cover--object' : ''}`} style={vars} aria-hidden="true">
      {showText ? (
        <>
          <div className="cover__title">{title}</div>
          {authors.length > 0 && <div className="cover__author">{lastNames(authors)}</div>}
        </>
      ) : (
        <div className="cover__mono">{monogram(title)}</div>
      )}
    </div>
  );
}

function monogram(title: string) {
  const words = title.replace(/^(the|a|an|die|n)\s+/i, '').split(/\s+/);
  return (words[0]?.[0] ?? '?').toUpperCase();
}

function lastNames(authors: string[]) {
  return authors.map((a) => a.split(' ').at(-1)).join(' & ');
}
