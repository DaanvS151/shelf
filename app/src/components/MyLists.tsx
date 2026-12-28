/** The lists somebody keeps: what they want to read, are reading and have read, what was lent out, what they wish for. */
import type { Library } from '../data/library';
import { Link } from './Bits';

const Count = ({ n }: { n: number }) => (n > 0 ? <small>{n}</small> : null);

/** The lists that aren't about your own reading. */
export function OtherLists({ library }: { library: Library }) {
  return (
    <>
      <Link to="/lent">
        Lent out <Count n={library.lent.length} />
      </Link>
      <Link to="/wishes">
        Wish list <Count n={library.data.wishlist.length} />
      </Link>
      <Link to="/bookcases">Bookcases</Link>
    </>
  );
}

export function MyLists({ library }: { library: Library }) {
  const read = library.owned.filter((b) => b.mine?.status === 'read').length;
  return (
    <nav className="chips mylists" aria-label="My lists">
      <Link to="/books?show=want">
        Want to read <Count n={library.wanted.length} />
      </Link>
      <Link to="/books?show=reading">
        Reading <Count n={library.underway.length} />
      </Link>
      <Link to="/books?show=read">
        Read <Count n={read} />
      </Link>
      <OtherLists library={library} />
      <Link to="/series">Series and gaps</Link>
      <Link to="/history">Scanned before</Link>
      <Link to="/chats">Chats</Link>
    </nav>
  );
}
