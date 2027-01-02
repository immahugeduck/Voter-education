import React, { useState, useEffect } from "react";
import { X, RefreshCw, ShieldCheck, ShieldAlert, Cpu, AlertCircle, Copy, Check } from "lucide-react";
import FirebaseBaselineBackupCard from "./FirebaseBaselineBackupCard";

interface ApiDiagnosticsModalProps {
  onClose: () => void;
}

interface DiagnosticResult {
  status: "valid" | "invalid" | "missing" | "error";
  message: string;
}

interface DiagnosticsData {
  gemini: DiagnosticResult;
  anthropic: DiagnosticResult;
  googleCivic: DiagnosticResult;
}

export default function ApiDiagnosticsModal({ onClose }: ApiDiagnosticsModalProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<DiagnosticsData | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Escape-key dismissal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const runTests = async () => {
    setLoading(true);
    try {
      const resp = await fetch("/api/civic/diagnostics");
      if (!resp.ok) {
        throw new Error(`Server returned HTTP ${resp.status}`);
      }
      const json = await resp.json();
      if (json.success && json.results) {
        setData(json.results);
      } else {
        throw new Error("Diagnostics response missing success indicator");
      }
    } catch (err: any) {
      console.warn("[Diagnostics] Key checks notice:", err?.message || err);
      setData({
        gemini: { status: "error", message: `Unable to retrieve server diagnostic: ${err.message}` },
        anthropic: { status: "error", message: `Unable to retrieve server diagnostic: ${err.message}` },
        googleCivic: { status: "error", message: `Unable to retrieve server diagnostic: ${err.message}` }
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runTests();
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "valid":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-mono font-bold bg-emerald-100 text-emerald-900 border border-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Valid &amp; Live
          </span>
        );
      case "invalid":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-mono font-bold bg-rose-100 text-rose-900 border border-rose-700">
            <ShieldAlert className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Invalid Credentials
          </span>
        );
      case "missing":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-mono font-bold bg-stone-200 text-stone-800 border border-stone-500">
            <AlertCircle className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            Not Configured
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-700">
            <AlertCircle className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            API Error
          </span>
        );
    }
  };

  const copyReport = () => {
    if (!data) return;
    const reportText = `The Citizens Sentinel System Diagnostic Report:
------------------------------------------------
1. Gemini 4 Hydrogen (Search Grounding & Main AI):
   Status: ${data.gemini.status.toUpperCase()}
   Details: ${data.gemini.message}

2. Anthropic (Failover Structured Models):
   Status: ${data.anthropic.status.toUpperCase()}
   Details: ${data.anthropic.message}

3. Google Civic Information API:
   Status: ${data.googleCivic.status.toUpperCase()}
   Details: ${data.googleCivic.message}
------------------------------------------------
Report generated at ${new Date().toLocaleString()}`;

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(reportText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }).catch(() => {});
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/70 backdrop-blur-xs animate-fade-in"
      id="diagnostics-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="diagnostics-modal-title"
        className="relative w-full max-w-2xl max-h-[90vh] bg-[#FAF7F0] rounded-none shadow-2xl border-2 border-[#1A1A1A] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b-2 border-[#1A1A1A] bg-[#F5F2EA] shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-1.5 bg-[#1A1A1A] text-amber-400 rounded-none shrink-0">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="diagnostics-modal-title" className="font-headline font-black text-[#1A1A1A] text-base sm:text-lg truncate">
                API Key Integrity Diagnostics
              </h3>
              <p className="text-[10px] font-mono text-stone-600 uppercase tracking-wide">
                Real-time status of service connections
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close diagnostics modal"
            className="p-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4" role="status" aria-live="polite">
              <RefreshCw className="h-9 w-9 text-[#1A1A1A] animate-spin" aria-hidden="true" />
              <div className="text-center">
                <p className="text-sm font-headline font-bold text-[#1A1A1A]">Dispatching live API queries...</p>
                <p className="text-xs font-mono text-stone-600 mt-1">
                  Testing response times and credentials on active service paths.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-xs sm:text-sm font-serif text-stone-700 leading-relaxed">
                The checklist below reflects the live response status of each configured provider. Valid credentials unlock search-grounded congressional lookups and Google Civic divisions lookup.
              </p>

              {data && (
                <div className="space-y-3.5">
                  <div className="p-4 border border-[#1A1A1A] bg-[#F5F2EA]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center space-x-2.5">
                        <span className="px-2 py-1 bg-[#1A1A1A] text-[#FBF9F5] font-mono text-[10px] font-bold">GEMINI</span>
                        <h4 className="font-headline font-bold text-sm text-[#1A1A1A]">Gemini 4 Hydrogen</h4>
                      </div>
                      {getStatusBadge(data.gemini.status)}
                    </div>
                    <p className="text-xs font-serif text-stone-800 mt-2.5 leading-normal">
                      {data.gemini.message}
                    </p>
                  </div>

                  <div className="p-4 border border-[#1A1A1A] bg-[#F5F2EA]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center space-x-2.5">
                        <span className="px-2 py-1 bg-[#1A1A1A] text-[#FBF9F5] font-mono text-[10px] font-bold">ANTHROPIC</span>
                        <h4 className="font-headline font-bold text-sm text-[#1A1A1A]">Claude Failover</h4>
                      </div>
                      {getStatusBadge(data.anthropic.status)}
                    </div>
                    <p className="text-xs font-serif text-stone-800 mt-2.5 leading-normal">
                      {data.anthropic.message}
                    </p>
                  </div>

                  <div className="p-4 border border-[#1A1A1A] bg-[#F5F2EA]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center space-x-2.5">
                        <span className="px-2 py-1 bg-[#1A1A1A] text-[#FBF9F5] font-mono text-[10px] font-bold">CIVIC</span>
                        <h4 className="font-headline font-bold text-sm text-[#1A1A1A]">Google Civic Info API</h4>
                      </div>
                      {getStatusBadge(data.googleCivic.status)}
                    </div>
                    <p className="text-xs font-serif text-stone-800 mt-2.5 leading-normal">
                      {data.googleCivic.message}
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-stone-300">
                <FirebaseBaselineBackupCard />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 bg-[#F5F2EA] border-t-2 border-[#1A1A1A] shrink-0">
          <button
            type="button"
            onClick={copyReport}
            disabled={loading || !data}
            className="inline-flex items-center px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider text-[#1A1A1A] bg-[#FAF7F0] border border-[#1A1A1A] hover:bg-stone-200 transition disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-700" aria-hidden="true" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Copy Report
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runTests}
              disabled={loading}
              className="inline-flex items-center px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider text-[#1A1A1A] bg-[#FAF7F0] border border-[#1A1A1A] hover:bg-stone-200 transition disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Re-Test
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-[#FBF9F5] bg-[#1A1A1A] hover:bg-stone-800 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
