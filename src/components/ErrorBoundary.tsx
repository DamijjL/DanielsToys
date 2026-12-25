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
        <div className="min-h-screen bg-[#061c45] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#eef7ff] mb-3">
              Algo salió mal
            </h1>
            <p className="text-sm text-[#b0d9ff] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-[#1558d6] text-[#eef7ff] text-sm font-semibold hover:bg-[#206bf0] transition-colors cursor-pointer"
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
