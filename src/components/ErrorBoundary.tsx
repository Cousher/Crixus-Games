import React from "react";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary] Unhandled render error:", error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign("/");
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEs =
      typeof navigator === "undefined" ||
      (typeof localStorage !== "undefined"
        ? (localStorage.getItem("lang") || "es").startsWith("es")
        : true);

    return (
      <div className="min-h-[60vh] w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#d4af37]/45 bg-gradient-to-b from-[#1e1710] to-[#100c08] p-6 sm:p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#2b2011] border border-[#d4af37]/60 flex items-center justify-center text-2xl">
            🏛️
          </div>
          <h2 className="font-display text-xl font-black text-[#ffe9a8] uppercase tracking-wider">
            {isEs ? "Ocurrió un error inesperado" : "Something went wrong"}
          </h2>
          <p className="text-sm text-[#c8bba0] leading-relaxed">
            {isEs
              ? "La vista se detuvo para proteger tu sesión y tus fichas. Podés recargar o volver al Coliseo."
              : "This view paused to protect your session and chips. You can reload or head back to the Colosseum."}
          </p>
          <div className="flex items-center justify-center gap-3 w-full pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#b8901f] via-[#ffe28a] to-[#b8901f] text-[#1a1204] font-black text-xs uppercase tracking-wider cursor-pointer hover:brightness-110 transition-all"
            >
              {isEs ? "Recargar" : "Reload"}
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#241b11] border border-[#d4af37]/40 text-[#ffe9a8] font-bold text-xs uppercase tracking-wider cursor-pointer hover:bg-[#312516] transition-all"
            >
              {isEs ? "Volver al inicio" : "Back to Home"}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
