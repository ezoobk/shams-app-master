import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(_error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="p-6 sm:p-8 bg-surface-card border border-border-subtle shadow-card rounded-card max-w-4xl mx-auto my-8 text-start space-y-4"
          dir="rtl"
        >
          <div className="flex items-start gap-3">
            <span className="p-2.5 rounded-full bg-danger-soft text-danger-ink shrink-0">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-ink">{this.props.title || 'حدث خطأ أثناء عرض المحتوى'}</h1>
              <p className="text-ink-muted text-sm mt-1">واجه التطبيق مشكلة أثناء عرض هذا الجزء.</p>
            </div>
          </div>
          <p
            className="text-ink font-mono text-xs bg-surface-muted p-3 rounded-control text-left break-words"
            dir="ltr"
          >
            {this.state.error && this.state.error.toString()}
          </p>
          <div className="flex flex-wrap gap-2 justify-end">
            <Button
              variant="secondary"
              icon={RotateCcw}
              onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
            >
              إعادة المحاولة
            </Button>
            <Button icon={RefreshCw} onClick={() => window.location.reload()}>
              تحديث التطبيق
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
