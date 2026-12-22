/** One screen that can't be drawn, or can't be fetched, doesn't take the rest of the app with it. */
import { Component, type ReactNode } from 'react';
import { Empty } from './Bits';

export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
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
          </p>
        </Empty>
      </main>
    );
  }
}
