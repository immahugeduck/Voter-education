import React, { useState, useEffect } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle,
  Flame,
  DollarSign,
  BookOpen,
  MessageSquare,
  ChevronRight,
  Copy,
  Check,
  RefreshCw,
  Scale,
  Compass,
} from "lucide-react";
import { AiInquiryContext, PendingBillSummary } from "../types";
import { parse as parsePartialJson } from "partial-json";
import { buildSummaryAiContext } from "../utils/aiContextBuilders";

interface BillDetailModalProps {
  billId: string;
  onClose: () => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

export default function BillDetailModal({
  billId,
  onClose,
  onAskAi,
}: BillDetailModalProps) {
  const [summary, setSummary] = useState<Partial<PendingBillSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Escape-key dismissal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadSummary() {
      try {
        setLoading(true);
        setError(null);
        setSummary({});

        const resp = await fetch(`/api/legislation/summarize-stream?id=${encodeURIComponent(billId)}`, {
          signal: controller.signal,
        });
        if (!resp.ok) throw new Error(`Server returned HTTP ${resp.status}`);
        if (!resp.body) throw new Error("No response body");

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let accumulatedJson = "";
        let sseBuffer = "";

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split("\n\n");
          sseBuffer = frames.pop() || "";

          for (const frame of frames) {
            const line = frame.trim();
            if (line.startsWith("data: ")) {
              setLoading(false);
              try {
                const data = JSON.parse(line.substring(6));
                if (typeof data.chunk === "string") {
                  accumulatedJson += data.chunk;
                }
                try {
                  const partial = parsePartialJson(accumulatedJson);
                  if (active && partial && typeof partial === "object") {
                    setSummary(partial as Partial<PendingBillSummary>);
                  }
                } catch {
                  // Ignore incomplete partial JSON frames
                }
              } catch {
                // Ignore malformed SSE line
              }
            }
          }
        }
      } catch (err: unknown) {
        if (active && (!(err instanceof Error) || err.name !== "AbortError")) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load the bill analysis. Please check your connection and retry."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSummary();
    return () => {
      active = false;
      controller.abort();
    };
  }, [billId, reloadNonce]);

  const handleCopyMarkdown = () => {
    if (!summary || !navigator.clipboard) return;
    const ctx = buildSummaryAiContext(billId, summary);
    if (ctx.copyText) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleAskInSentinelAi = (customFirstPrompt?: string) => {
    if (!onAskAi || !summary) return;
    const ctx = buildSummaryAiContext(billId, summary);
    if (customFirstPrompt) {
      ctx.suggestedPrompts = [
        customFirstPrompt,
        ...(ctx.suggestedPrompts || []).filter((p) => p !== customFirstPrompt),
      ];
    }
    onClose();
    onAskAi(ctx);
  };

  return (
    <div
      className="fixed inset-0 bg-stone-900/80 backdrop-blur-xs flex items-center justify-end z-50 animate-fade-in"
      id="bill-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-modal-title"
        className="w-full max-w-4xl bg-[#FAF7F0] border-l-0 sm:border-l-4 border-double border-[#1A1A1A] h-full flex flex-col shadow-2xl relative"
        id="bill-modal-container"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#F5F2EA] border-b-2 border-[#1A1A1A] flex items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-2 min-w-0">
            <span
              id="bill-modal-title"
              className="px-2.5 py-1 text-xs font-mono font-bold bg-[#1A1A1A] text-[#FBF9F5]"
            >
              {billId}
            </span>
            <span className="text-[11px] font-mono uppercase tracking-wider text-stone-700 hidden sm:inline">
              Non-Partisan Legislative Briefing
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!loading && summary && (
              <>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-2.5 sm:px-3 py-1.5 bg-[#FAF7F0] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Copy Brief</span>
                      <span className="sm:hidden">Copy</span>
                    </>
                  )}
                </button>
                {onAskAi && (
                  <button
                    type="button"
                    onClick={() => handleAskInSentinelAi()}
                    className="px-2.5 sm:px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ask in Sentinel AI</span>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              id="close-bill-modal"
              aria-label="Close bill detail dialog"
              className="p-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6" id="bill-modal-body">
          {loading && (
            <div className="space-y-4 font-mono" role="status" aria-live="polite">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                <div className="h-10 bg-stone-300" />
                <div className="h-10 bg-stone-300" />
                <div className="h-10 bg-stone-300" />
              </div>
              <p className="text-xs text-stone-700 uppercase tracking-wider text-center py-6">
                Compiling plain-language legislative summary for {billId}...
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950 font-serif"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                <div>
                  <h2 className="font-headline font-bold text-sm">Unable to Load Bill Briefing</h2>
                  <p className="text-xs text-rose-900 mt-1">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 text-xs bg-rose-900 text-[#FBF9F5] px-3.5 py-2 font-mono font-bold uppercase cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loading && !error && summary && (
            <div className="space-y-6 font-serif">
              {/* Title & One-Liner */}
              <div className="border-b-2 border-[#1A1A1A] pb-4 space-y-2">
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-900">
                  119th Congress Plain-Language Record
                </p>
                <h2 className="text-xl sm:text-2xl font-headline font-black text-[#1A1A1A] leading-tight">
                  {summary.officialTitle || `Legislation ${billId}`}
                </h2>
                {summary.oneLiner && (
                  <p className="text-sm font-serif text-stone-900 bg-[#F5F2EA] p-3 border-l-4 border-[#1A1A1A]">
                    {summary.oneLiner}
                  </p>
                )}
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F5F2EA] p-4 border-2 border-[#1A1A1A] font-mono">
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">Primary Sponsor</span>
                  <span className="text-xs font-bold text-[#1A1A1A] mt-0.5 block">
                    {summary.sponsorName || "119th Congress Sponsor"}
                  </span>
                </div>
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">Chamber &amp; Party</span>
                  <span className="text-xs font-bold text-[#1A1A1A] mt-0.5 block">
                    {summary.sponsorPartyChamber || "119th Congress"}
                  </span>
                </div>
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">Current Status</span>
                  <span className="text-xs font-bold text-emerald-900 mt-0.5 block">
                    {summary.status || "Active Consideration"}
                  </span>
                </div>
              </div>

              {/* Unbiased Summary */}
              {summary.plainSummary && (
                <section className="space-y-2" aria-labelledby="unbiased-summary-heading">
                  <h3
                    id="unbiased-summary-heading"
                    className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <BookOpen className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>Unbiased Summary</span>
                  </h3>
                  <div className="text-sm font-serif text-[#1A1A1A] leading-relaxed bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                    {summary.plainSummary}
                  </div>
                </section>
              )}

              {/* Background & Legislative Context */}
              {summary.backgroundContext && (
                <section className="space-y-2" aria-labelledby="background-context-heading">
                  <h3
                    id="background-context-heading"
                    className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <Compass className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>Background &amp; Legislative Context</span>
                  </h3>
                  <div className="text-sm font-serif text-stone-900 leading-relaxed bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                    {summary.backgroundContext}
                  </div>
                </section>
              )}

              {/* Key Statutory Provisions */}
              {(summary.keyProvisions || []).length > 0 && (
                <section className="space-y-3" aria-labelledby="key-provisions-heading">
                  <h3
                    id="key-provisions-heading"
                    className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <ChevronRight className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>What the Bill Does (Key Provisions)</span>
                  </h3>
                  <ul className="grid grid-cols-1 gap-2.5 text-xs sm:text-sm">
                    {(summary.keyProvisions || []).map((prov, i) => (
                      <li key={i} className="flex gap-2.5 p-3 bg-[#F5F2EA] border border-[#1A1A1A]">
                        <CheckCircle className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="text-stone-900 leading-relaxed">{prov}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Potential Outcomes */}
              {summary.potentialOutcomes && summary.potentialOutcomes.length > 0 && (
                <section className="space-y-3" aria-labelledby="potential-outcomes-heading">
                  <h3
                    id="potential-outcomes-heading"
                    className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <Scale className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>Potential Outcomes &amp; Real-World Impact</span>
                  </h3>
                  <ul className="grid grid-cols-1 gap-2.5 text-xs sm:text-sm">
                    {summary.potentialOutcomes.map((outcome, i) => (
                      <li key={i} className="flex gap-2.5 p-3 bg-[#F5F2EA] border border-[#1A1A1A]">
                        <span className="font-mono font-bold text-[#1A1A1A] shrink-0 tabular-nums">
                          0{i + 1}.
                        </span>
                        <span className="text-stone-900 leading-relaxed">{outcome}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Pros & Cons */}
              <section aria-label="Arguments for and against" className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="bg-[#F5F2EA] border-2 border-emerald-900 p-4 space-y-2.5">
                  <h4 className="font-mono font-bold text-xs text-emerald-950 uppercase tracking-wider flex items-center gap-2 border-b border-emerald-900/30 pb-1">
                    <CheckCircle className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    <span>Pros (Supporters&rsquo; Case)</span>
                  </h4>
                  <ul className="space-y-2">
                    {(summary.pros || []).map((pro, idx) => (
                      <li key={idx} className="text-xs text-stone-900 flex gap-1.5 leading-relaxed">
                        <span className="text-emerald-800 font-bold" aria-hidden="true">•</span>
                        <span>{pro}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#F5F2EA] border-2 border-rose-900 p-4 space-y-2.5">
                  <h4 className="font-mono font-bold text-xs text-rose-950 uppercase tracking-wider flex items-center gap-2 border-b border-rose-900/30 pb-1">
                    <Flame className="h-4 w-4 text-rose-800" aria-hidden="true" />
                    <span>Cons (Critics&rsquo; Concerns)</span>
                  </h4>
                  <ul className="space-y-2">
                    {(summary.cons || []).map((con, idx) => (
                      <li key={idx} className="text-xs text-stone-900 flex gap-1.5 leading-relaxed">
                        <span className="text-rose-800 font-bold" aria-hidden="true">•</span>
                        <span>{con}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Fiscal & CBO Impact */}
              {summary.financialImpact && (
                <section
                  className="bg-[#F5F2EA] border-2 border-[#1A1A1A] p-4 space-y-2"
                  aria-labelledby="fiscal-outlook-heading"
                >
                  <h4
                    id="fiscal-outlook-heading"
                    className="font-mono font-bold text-xs text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5"
                  >
                    <DollarSign className="h-4 w-4" aria-hidden="true" />
                    <span>Fiscal &amp; Budgetary Outlook (CBO Context)</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-800 leading-relaxed">
                    {summary.financialImpact}
                  </p>
                </section>
              )}

              {/* Unified Sentinel AI Handoff Footer */}
              <section
                aria-labelledby="bill-ai-handoff-heading"
                className="bg-[#1A1A1A] text-[#FBF9F5] p-5 border-2 border-[#1A1A1A] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3
                      id="bill-ai-handoff-heading"
                      className="text-sm font-headline font-black uppercase tracking-wider flex items-center gap-2"
                    >
                      <MessageSquare className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      <span>Have Questions About {summary.billId || billId}?</span>
                    </h3>
                    <p className="text-xs text-stone-300 font-serif mt-1">
                      Open this bill directly in the unified Sentinel AI tab or copy the complete brief to your clipboard.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="px-3.5 py-2 bg-stone-800 hover:bg-stone-700 text-[#FBF9F5] border border-stone-600 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Copied Brief</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Brief</span>
                        </>
                      )}
                    </button>
                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() => handleAskInSentinelAi()}
                        className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#1A1A1A] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open in Sentinel AI</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
