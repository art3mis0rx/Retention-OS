import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let raw = error?.message || 'An unexpected error occurred.';
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
      if (parsed && typeof parsed.error === 'string') {
        raw = parsed.error;
      }
    } catch {
      // Plain error message
    }

    if (raw.toLowerCase().includes('quota exceeded')) {
      isQuotaError = true;
    }

    const friendly = isQuotaError
      ? 'Daily cloud database quota has been reached. Your local data stays safe and cloud sync will resume tomorrow.'
      : raw.includes('Missing or insufficient permissions')
        ? 'You do not have permission for this cloud sync action. Please sign in again and retry.'
        : 'Something went wrong while rendering the app. Reload to recover cleanly.';

    return {
      hasError: true,
      message: friendly,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md liquid-glass-strong p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-base font-extrabold">
                {this.state.isQuotaError ? 'Cloud sync quota reached' : 'Something went wrong'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {this.state.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 ui-btn-primary px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reload app
          </button>
        </div>
      </div>
    );
  }
}
