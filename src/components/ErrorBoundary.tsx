import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'Ocurrió un problema inesperado al cargar la tienda.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('quota')) {
          displayMessage = 'Se alcanzó el límite diario temporal de la base de datos. Intenta de nuevo mañana.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          displayMessage = 'No tienes permisos suficientes para completar esta operación.';
        }
      }
    } catch {
      if (error.message && error.message.length < 180) {
        displayMessage = error.message;
      }
    }
    return { hasError: true, message: displayMessage };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught ErrorBoundary error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#071c47] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0c2861] border border-[#224e9e] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#e8f4ff] mb-3">
              Algo salió mal
            </h1>
            <p className="text-sm text-[#a6c8f0] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-[#1761db] text-[#e8f4ff] text-sm font-semibold hover:bg-[#2270f0] transition-colors cursor-pointer"
            >
              Recargar tienda
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
