import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) this.props.onReset();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    if (this.props.compact) {
      return (
        <div
          role="alert"
          data-testid="error-boundary-fallback"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 sm:p-8 text-center max-w-xl mx-auto my-8"
        >
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-900 mb-1">Something went wrong</h3>
          <p className="text-sm text-slate-600 mb-5">
            This section hit an unexpected error. Try reloading the view.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition"
            >
              <RefreshCw className="w-4 h-4" /> Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        role="alert"
        data-testid="error-boundary-fallback"
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-white/10 p-8 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold font-serif text-white mb-2">Unexpected application error</h1>
          <p className="text-sm text-slate-400 mb-6">
            Please reload the page to recover. If the issue keeps happening, return home or contact support.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition"
            >
              <RefreshCw className="w-4 h-4" /> Reload App
            </button>
            <a
              href="/"
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
            >
              <Home className="w-4 h-4" /> Go Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
