import { Camera, Inbox, LibraryBig, Search } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useLibrary } from '../data/store';
import { navigate, useRoute } from '../lib/router';

const TABS = [
  { href: '/', label: 'Search', icon: Search, match: ['search', 'book'] },
  { href: '/review', label: 'Review', icon: Inbox, match: ['review'] },
  { href: '/scan', label: 'Scan', icon: Camera, match: ['scan'] },
  { href: '/stats', label: 'Library', icon: LibraryBig, match: ['stats'] },
] as const;

export function BottomNav() {
  const route = useRoute();
  const { openReviews } = useLibrary();

  const go = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    navigate(href, { direction: 'tab' });
  };

  return (
    <nav className="nav" aria-label="Main">
      <div className="nav__inner">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = (match as readonly string[]).includes(route.name);
          const badge = href === '/review' && openReviews.length > 0 ? openReviews.length : null;
          return (
            <a
              key={href}
              href={href}
              className="nav__item"
              aria-current={active ? 'page' : undefined}
              onClick={(e) => go(e, href)}
            >
              <span className="nav__pill">
                <Icon size={21} strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                {badge !== null && (
                  <span className="nav__badge" aria-label={`${badge} waiting`}>
                    {badge}
                  </span>
                )}
              </span>
              {label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
