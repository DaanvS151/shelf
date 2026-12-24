/** One screen that can't be drawn, or can't be fetched, doesn't take the rest of the app with it. `whole`: it is the app itself. */
import { Component, type ReactNode } from 'react';
import { broke } from '../lib/diary';
import { Empty, Link } from './Bits';

export class Guard extends Component<{ children: ReactNode; whole?: boolean }, { broken: boolean; offline?: boolean }> {
  state = { broken: false, offline: false };
  static getDerivedStateFromError = () => ({ broken: true });
  /** A part that failed to load is only asked for again by a new page, and that can go by itself. */
  private readonly again = () => this.state.broken && location.reload();
  /** Without a connection a new page would be an empty one. */
  private readonly tryAgain = () => (navigator.onLine ? this.again() : this.setState({ offline: true }));
  componentDidCatch(error: unknown) {
    broke(error, this.props.whole ? 'the whole app' : 'the screen');
    document.getElementById('opening')?.remove(); // it would hide this for ever
  }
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
        <Empty title={this.props.whole ? "Shelf didn't open" : "This screen didn't open"}>
          <p role="status">{this.state.offline ? 'Still no connection. It opens by itself as soon as there is one.' : "The connection may have dropped, or something in it can't be shown."}</p>
          <p className="buttons">
            <button type="button" className="button" onClick={this.tryAgain}>
              Try again
            </button>
            {!this.props.whole && (
              <Link className="button button--soft" to="/">
                Back to the library
              </Link>
            )}
          </p>
        </Empty>
      </main>
    );
  }
}
