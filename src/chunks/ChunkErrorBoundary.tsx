import { Component, type ReactNode } from 'react';
import { builtinCopy } from './builtinCopy';
import { isChunkLoadError } from './importWithRetry';
import { retryFailedScreens } from './lazyScreen';

type Props = {
  children: ReactNode;
  /** A change (e.g. another screen) clears the error, so navigating away from a broken screen recovers. */
  resetKey?: string;
  /** Renders nothing instead of the message: for optional sections whose failure should not disturb the page. */
  quiet?: boolean;
};

/**
 * Catches a screen that failed to load (or render) so the rest of the app stays on screen. Its wording is built in,
 * because the failure may be the language table itself.
 */
export class ChunkErrorBoundary extends Component<Props, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) { return { error: error ?? new Error('unknown') }; }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  private retry = () => { retryFailedScreens(); this.setState({ error: null }); };

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.quiet) return null;
    const loadFailure = isChunkLoadError(this.state.error);
    return (
      <main><div className="page chunk-error" role="alert">
        <h1>{builtinCopy(loadFailure ? 'screenTitle' : 'crashTitle')}</h1>
        <p>{builtinCopy(loadFailure ? 'screenHint' : 'crashHint')}</p>
        <div className="chunk-error-actions">
          <button type="button" className="button button-primary" onClick={this.retry}>{builtinCopy('retry')}</button>
          <button type="button" className="button button-quiet" onClick={() => window.location.reload()}>{builtinCopy('reload')}</button>
        </div>
      </div></main>
    );
  }
}
