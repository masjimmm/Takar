import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan saat memproses data.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Takar ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMsg =
        'Terjadi kendala saat menghubungkan ke basis data. Pastikan akun Google sudah masuk dan coba muat ulang.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error && String(parsed.error).toLowerCase().includes('permission')) {
          friendlyMsg =
            'Akses ke basis data ditolak untuk sesi ini. Silakan masuk ulang menggunakan akun Google yang terverifikasi.';
        } else if (parsed?.error && String(parsed.error).toLowerCase().includes('quota')) {
          friendlyMsg =
            'Kuota harian basis data Firebase telah tercapai dan akan diperbarui besok.';
        }
      } catch {
        // non-JSON error message
      }

      return (
        <div className="relative min-h-screen w-full flex items-center justify-center px-4 py-10">
          <div className="mesh-canvas" aria-hidden="true">
            <div className="mesh-orb mesh-orb-1" />
            <div className="mesh-orb mesh-orb-2" />
            <div className="mesh-orb mesh-orb-3" />
          </div>

          <div className="relative z-10 w-full max-w-md ios-glass-strong rounded-[30px] p-6 sm:p-7 text-slate-800 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Kendala Sinkronisasi Data</h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-1.5">
                {friendlyMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[46px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
