import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary] Uncaught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full max-w-lg mx-auto my-16 p-6 sm:p-8 bg-[#16191d] border border-red-500/30 rounded-2xl shadow-2xl text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-900/20 border border-red-500/30 flex items-center justify-center text-2xl">
            ⚠️
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Beklenmeyen bir hata oluştu</h2>
          <p className="text-sm text-base-content/60 mb-6">
            Sayfa yüklenirken veya yeni güncelleme sonrası önbellek uyuşmazlığı yaşanmış olabilir.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => window.location.reload()}
              className="btn bg-indigo-600 hover:bg-indigo-700 text-white border-none shadow-lg shadow-indigo-900/50"
            >
              Sayfayı Yenile
            </button>
            <button
              onClick={() => { window.location.href = '/'; }}
              className="btn btn-outline border-base-300 text-base-content/80 hover:bg-base-200"
            >
              Ana Sayfaya Dön
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
