import React from 'react';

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
        <div className="p-8 text-red-600 font-bold bg-red-50 border border-red-200 rounded-xl max-w-4xl mx-auto my-8 text-start" dir="rtl">
          <h1 className="text-2xl mb-2 text-red-800">{this.props.title || 'حدث خطأ أثناء عرض المحتوى'}</h1>
          <p className="mb-4 text-slate-700 text-sm">واجه التطبيق مشكلة أثناء عرض هذا الجزء.</p>
          <p className="mb-4 text-slate-800 font-mono text-xs bg-white p-3 rounded border border-red-200 text-left" dir="ltr">
            {this.state.error && this.state.error.toString()}
          </p>
          <div className="flex gap-3 justify-end">
            <button
              onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-sm font-bold"
            >
              إعادة المحاولة
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold"
            >
              تحديث التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
