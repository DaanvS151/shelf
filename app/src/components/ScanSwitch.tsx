/** The two things the camera is for: a book in your hand, or your own shelves. */
import { Link } from './Bits';

export function ScanSwitch({ now, questions }: { now: '/lens' | '/scan'; questions: number }) {
  return (
    <nav className="scanfor" aria-label="What to scan">
      <Link to="/lens" replace still aria-current={now === '/lens' ? 'page' : undefined}>
        Do I have it?
      </Link>
      <Link to="/scan" replace still aria-current={now === '/scan' ? 'page' : undefined}>
        My shelves
        {questions > 0 && (
          <i className="nav__badge" aria-label={`${questions} to check`}>
            {questions}
          </i>
        )}
      </Link>
    </nav>
  );
}
