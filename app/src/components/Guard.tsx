/** One screen that can't be drawn, or can't be fetched, doesn't take the rest of the app with it. */
import { Component, type ReactNode } from 'react';
import { Empty, Link } from './Bits';

export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  /** A part that failed to load is only asked for again by a new page, and that can go by itself. */
  private readonly again = () => this.state.broken && location.reload();
  componentDidMount() {
    addEventListener('online', this.again);
  }
  componentWillUnmount() {
    removeEventListener('online', this.again);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main>
        <Empty title="This screen didn't open">
          <p>The connection may have dropped, or something in it can't be shown.</p>
          <p className="buttons">
            <button type="button" className="button" onClick={() => location.reload()}>
              Try again
            </button>
            <Link className="button button--soft" to="/">
              Back to the library
            </Link>
          </p>
        </Empty>
      </main>
    );
  }
}
