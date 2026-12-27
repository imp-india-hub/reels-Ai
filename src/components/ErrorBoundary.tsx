import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { formatFriendlyFirestoreError } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFriendlyFirestoreError(error),
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[TubeWave ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-blue-50/40 px-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-blue-200 bg-white p-7 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-orange-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-extrabold text-blue-950">
              Something went wrong
            </h1>
            <p className="text-xs leading-relaxed text-slate-600">
              {this.state.message || 'An unexpected error occurred while loading TubeWave Studio.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload Studio</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
