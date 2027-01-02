import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected rendering error occurred."
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[Citizens Sentinel ErrorBoundary]", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render() {
    if (this.state.hasError) {
      let displayMessage = this.state.errorMessage;
      let firestoreDetail: { operationType?: string; path?: string; error?: string } | null = null;
      if (displayMessage.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(displayMessage);
          if (parsed && (parsed.operationType || parsed.error)) {
            firestoreDetail = parsed;
            displayMessage = parsed.error || displayMessage;
          }
        } catch {
          // Non-JSON error string; keep original
        }
      }

      return (
        <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-6 font-serif text-[#1A1A1A]">
          <div
            role="alert"
            className="max-w-lg w-full bg-[#FAF7F0] border-4 border-double border-[#1A1A1A] p-6 space-y-4 shadow-md"
          >
            <div className="flex items-center gap-2.5 border-b-2 border-[#1A1A1A] pb-3">
              <AlertTriangle className="h-6 w-6 text-rose-800 shrink-0" aria-hidden="true" />
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-stone-600 block">
                  PRESS DESK INTERRUPT
                </span>
                <h1 className="font-headline font-black text-lg text-[#1A1A1A]">
                  The Citizens Sentinel encountered a display error
                </h1>
              </div>
            </div>
            <p className="text-xs text-stone-700 leading-relaxed">
              Something went wrong while rendering this edition. You can retry loading the current view or reload the page.
            </p>
            {displayMessage && (
              <div className="p-3 bg-[#F5F2EA] border border-stone-400 font-mono text-[11px] text-rose-900 break-words space-y-1">
                {firestoreDetail?.operationType && (
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-700">
                    Data Sync ({firestoreDetail.operationType}
                    {firestoreDetail.path ? ` · ${firestoreDetail.path}` : ""})
                  </div>
                )}
                <div>{displayMessage}</div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry View
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#F5F2EA] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Reload Edition
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
