/** The three things the camera is for: finding one of your books, a book in your hand, and your own shelves. */
import { Link } from './Bits';

export function ScanSwitch({ now, questions }: { now: '/find' | '/lens' | '/scan'; questions: number }) {
  return (
    <nav className="scanfor" aria-label="What the camera is for">
      <Link to="/find" replace still aria-current={now === '/find' ? 'page' : undefined}>
        Find a book
      </Link>
      <Link to="/lens" replace still aria-current={now === '/lens' ? 'page' : undefined}>
        Do I have it?
      </Link>
      <Link to="/scan" replace still aria-current={now === '/scan' ? 'page' : undefined}>
        Scan shelves
        {questions > 0 && (
          <i className="nav__badge" aria-label={`${questions} to check`}>
            {questions}
          </i>
        )}
      </Link>
    </nav>
  );
}
