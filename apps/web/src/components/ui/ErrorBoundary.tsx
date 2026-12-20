import React from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected rendering error occurred.",
    };
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: "" });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0A0A0C] px-4 text-[#F5F5F7]">
          <div className="w-full max-w-md rounded-[14px] border border-[#DFC496]/25 bg-[#111114] p-7 text-center shadow-[inset_0_1px_0_rgba(223,196,150,0.12)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-rose-300/30 bg-rose-500/[0.08] text-rose-300/90">
              <ShieldAlert className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <h1 className="mt-4 font-serif text-2xl font-normal text-[#F5F5F7]">
              Vault Interface Interrupted
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Your encrypted on-chain assets remain completely unaffected. Reload the terminal to restore the session.
            </p>
            <div className="mt-4 rounded-[10px] border border-white/[0.07] bg-[#0D0D10] px-3 py-2 font-mono text-[11px] text-zinc-400 break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="luxury-btn mt-5 inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] px-5 py-2.5 text-xs font-medium text-[#0A0A0C] hover:bg-white"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.7} />
              Reload CipherVault
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
