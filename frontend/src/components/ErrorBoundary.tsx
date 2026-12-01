import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

type Props = { children: ReactNode; label: string };
type State = { error: Error | null };

export class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[EVision] ${this.props.label} failed to render`, error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface px-6 py-16 text-center"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-peach/60 ring-1 ring-peach-deep/25">
          <AlertTriangle className="h-4 w-4 text-ink-soft" aria-hidden="true" />
        </span>
        <p className="mt-4 text-sm font-semibold text-ink">{this.props.label} could not be displayed</p>
        <p className="mt-1 max-w-md text-sm text-ink-muted">
          Something went wrong while rendering this page. The rest of EVision is still available from the sidebar.
        </p>
        <button
          type="button"
          onClick={() => this.setState({ error: null })}
          className="mt-5 inline-flex items-center gap-2 rounded-md border border-line bg-canvas px-3 py-1.5 text-sm font-medium text-ink-soft hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }
}
