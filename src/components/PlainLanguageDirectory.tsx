import React, { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Search,
  BookOpen,
  User,
  Loader2,
  AlertTriangle,
  RefreshCw,
  MessageSquare,
  Copy,
  Check,
  Wand2,
} from "lucide-react";
import { parse as parsePartialJson } from "partial-json";
import { AiInquiryContext, SearchedBill } from "../types";
import { getFirebaseBaseline } from "../services/firebaseBackupService";
import FirebaseBaselineBackupCard from "./FirebaseBaselineBackupCard";
import { buildBillAiContext, buildSearchedBillAiContext } from "../utils/aiContextBuilders";

interface PlainLanguageDirectoryProps {
  onSelectBill: (id: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

interface CustomSummaryResult {
  title?: string;
  purpose?: string;
  provisions?: string;
  impact?: string;
}

type DirectoryTab = "directory" | "summarizer";

export default function PlainLanguageDirectory({
  onSelectBill,
  onAskAi,
}: PlainLanguageDirectoryProps) {
  const [activeTab, setActiveTab] = useState<DirectoryTab>("directory");

  // Directory Search State
  const [searchQuery, setSearchQuery] = useState("");
  const [bills, setBills] = useState<SearchedBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Custom Bill Summarizer State
  const [customTitle, setCustomTitle] = useState("");
  const [customText, setCustomText] = useState("");
  const [customResult, setCustomResult] = useState<CustomSummaryResult | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [copiedCustom, setCopiedCustom] = useState(false);

  const performSearch = useCallback(async (queryText: string) => {
    try {
      setLoading(true);
      setError(null);
      const resp = await fetch(`/api/legislation/search?q=${encodeURIComponent(queryText)}`);
      if (!resp.ok) {
        throw new Error(`Legislative search returned HTTP ${resp.status}.`);
      }
      const data = await resp.json();
      if (data && Array.isArray(data.data) && data.data.length > 0) {
        const parsed: SearchedBill[] = data.data
          .filter((item: Record<string, unknown>) => Boolean(item?.id || item?.billId))
          .map((item: Record<string, unknown>) => ({
            id: String(item.id || item.billId),
            title: String(item.title || item.officialTitle || `Legislation ${item.id || item.billId}`),
            sponsor: String(item.sponsor || item.sponsorName || "119th Congress Sponsor"),
            status: String(item.status || item.outcome || "Active Review"),
            oneLiner: String(item.oneLiner || item.synopsis || ""),
            category: item.category ? String(item.category) : undefined,
          }));
        setBills(parsed);
        return;
      }

      // Fallback to Firebase baseline archive if live search returns empty for blank query
      if (!queryText.trim()) {
        const fbBaseline = await getFirebaseBaseline<Record<string, unknown>>("accomplishments");
        if (fbBaseline && fbBaseline.length > 0) {
          const parsed: SearchedBill[] = fbBaseline
            .filter((item) => Boolean(item?.id || item?.billId))
            .map((item) => ({
              id: String(item.id || item.billId),
              title: String(item.title || item.officialTitle || `Legislation ${item.id || item.billId}`),
              sponsor: String(item.sponsor || item.sponsorName || "119th Congress Sponsor"),
              status: String(item.status || item.outcome || "Active Review"),
              oneLiner: String(item.oneLiner || item.synopsis || ""),
              category: item.category ? String(item.category) : undefined,
            }));
          setBills(parsed);
          return;
        }
      }

      setBills([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to search the 119th Congress bill directory.";
      setError(msg);
      setBills([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(searchQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, performSearch]);

  const handleCopyBill = (bill: SearchedBill) => {
    const ctx = buildSearchedBillAiContext(bill);
    if (ctx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopiedId(bill.id);
      setTimeout(() => setCopiedId((prev) => (prev === bill.id ? null : prev)), 2000);
    }
  };

  const runCustomSummary = useCallback(async () => {
    const trimmedTitle = customTitle.trim();
    const trimmedText = customText.trim();
    if (!trimmedTitle && !trimmedText) {
      setCustomError("Enter a bill title or paste legislative text to translate into plain language.");
      return;
    }

    setCustomLoading(true);
    setCustomError(null);
    setCustomResult({});

    try {
      const resp = await fetch("/api/legislation/summarize-custom-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billTitle: trimmedTitle, billText: trimmedText }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`Custom summarizer returned HTTP ${resp.status}.`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let sseBuffer = "";
      let jsonAccumulator = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split("\n\n");
        sseBuffer = events.pop() || "";

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6);
          if (payload === "[DONE]") continue;
          try {
            const parsedEvt = JSON.parse(payload);
            if (parsedEvt?.chunk) {
              jsonAccumulator += parsedEvt.chunk;
              const cleanStr = jsonAccumulator.replace(/^```json\s*/i, "").replace(/```\s*$/i, "");
              try {
                const partial = parsePartialJson(cleanStr);
                if (partial && typeof partial === "object") {
                  setCustomResult(partial as CustomSummaryResult);
                }
              } catch {
                // Continue buffering partial JSON
              }
            }
          } catch {
            // Ignore malformed SSE event line
          }
        }
      }

      if (!jsonAccumulator.trim()) {
        throw new Error("The summarizer stream ended without returning a translation.");
      }
    } catch (err: unknown) {
      setCustomError(
        err instanceof Error ? err.message : "Could not generate a plain-language summary right now."
      );
      setCustomResult(null);
    } finally {
      setCustomLoading(false);
    }
  }, [customTitle, customText]);

  const handleCopyCustomSummary = () => {
    if (!customResult || !navigator.clipboard) return;
    const text = [
      `# ${customResult.title || customTitle || "Custom Legislative Summary"}`,
      customResult.purpose ? `\nPurpose:\n${customResult.purpose}` : null,
      customResult.provisions ? `\nKey Provisions:\n${customResult.provisions}` : null,
      customResult.impact ? `\nPotential Impact:\n${customResult.impact}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedCustom(true);
    setTimeout(() => setCopiedCustom(false), 2000);
  };

  return (
    <div className="space-y-6">
      <FirebaseBaselineBackupCard
        compact
        className="mb-2"
        onBackupComplete={() => performSearch(searchQuery)}
      />

      {/* Header & Accessible Sub-Tabs */}
      <section
        aria-labelledby="bills-directory-heading"
        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
      >
        <div className="border-b border-stone-300 pb-3">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
            119th Congress Legislative Docket
          </p>
          <h1
            id="bills-directory-heading"
            className="text-xl sm:text-2xl font-headline font-black text-[#1A1A1A] flex items-center gap-2 mt-1"
          >
            <FileText className="h-5 w-5 text-[#1A1A1A] shrink-0" aria-hidden="true" />
            <span>Bills &amp; Plain-Language Desk</span>
          </h1>
          <p className="text-stone-700 text-xs sm:text-sm font-serif mt-1 leading-relaxed">
            Search active 119th Congress measures or paste legislative draft text for a neutral translation. Any bill can be copied or sent straight to Sentinel AI.
          </p>
        </div>

        {/* WCAG 2.2 AA Tablist */}
        <div
          role="tablist"
          aria-label="Bills directory modes"
          className="flex flex-col sm:flex-row border-2 border-[#1A1A1A] bg-[#F5F2EA] p-1 gap-1"
        >
          <button
            id="tab-bills-directory"
            type="button"
            role="tab"
            aria-selected={activeTab === "directory"}
            aria-controls="panel-bills-directory"
            onClick={() => setActiveTab("directory")}
            className={`flex-1 py-2.5 px-3 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              activeTab === "directory"
                ? "bg-[#1A1A1A] text-[#FBF9F5]"
                : "text-stone-800 hover:bg-stone-200"
            }`}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>119th Congress Directory</span>
          </button>
          <button
            id="tab-custom-summarizer"
            type="button"
            role="tab"
            aria-selected={activeTab === "summarizer"}
            aria-controls="panel-custom-summarizer"
            onClick={() => setActiveTab("summarizer")}
            className={`flex-1 py-2.5 px-3 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              activeTab === "summarizer"
                ? "bg-[#1A1A1A] text-[#FBF9F5]"
                : "text-stone-800 hover:bg-stone-200"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom Bill Summarizer</span>
          </button>
        </div>
      </section>

      {/* PANEL 1: BILLS DIRECTORY */}
      {activeTab === "directory" && (
        <div
          id="panel-bills-directory"
          role="tabpanel"
          aria-labelledby="tab-bills-directory"
          className="space-y-5"
        >
          <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                performSearch(searchQuery);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <label htmlFor="bills-directory-search" className="sr-only">
                Search bills by keyword, sponsor, or bill number
              </label>
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-600">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </span>
                <input
                  id="bills-directory-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by keyword, sponsor, or bill ID (e.g., energy, veterans, tax)..."
                  className="w-full pl-9 pr-4 py-2.5 bg-[#FBF9F5] border border-[#1A1A1A] text-sm text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                />
              </div>
              <button
                type="submit"
                id="directory-search-submit"
                disabled={loading}
                className="px-5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:opacity-60 text-[#FBF9F5] font-mono font-bold uppercase tracking-wider text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Search Bills
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-stone-700 font-mono font-bold uppercase">Quick Topics:</span>
              {["Insulin & PBM Reform", "Grid Reliability", "Veterans Benefits", "Frontier AI Safety"].map(
                (tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSearchQuery(tag);
                      performSearch(tag);
                    }}
                    className="px-2.5 py-1 bg-[#F5F2EA] hover:bg-stone-200 text-[#1A1A1A] text-[11px] font-mono border border-stone-400 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    {tag}
                  </button>
                )
              )}
            </div>
          </div>

          {loading ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center p-14 space-y-3 bg-[#FAF7F0] border-2 border-[#1A1A1A]"
            >
              <Loader2 className="h-7 w-7 text-[#1A1A1A] animate-spin" aria-hidden="true" />
              <span className="text-xs font-mono uppercase tracking-wider text-stone-700 font-bold">
                Searching 119th Congress legislative records...
              </span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="p-5 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-rose-950"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                <div>
                  <h2 className="font-headline font-bold text-sm">Directory Search Error</h2>
                  <p className="text-xs font-serif mt-0.5">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => performSearch(searchQuery)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase font-bold bg-rose-900 text-[#FBF9F5] hover:bg-rose-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : bills.length === 0 ? (
            <div className="p-10 bg-[#FAF7F0] border-2 border-[#1A1A1A] text-center space-y-3">
              <p className="text-sm font-serif text-stone-800">
                No bills matched your search query. Try a broader policy keyword or clear your search filter.
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    performSearch("");
                  }}
                  className="px-4 py-2 text-xs font-mono uppercase font-bold border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Show Recent Bills
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bills.map((bill) => {
                const aiCtx = buildSearchedBillAiContext(bill);
                return (
                  <article
                    key={bill.id}
                    id={`dir-card-${bill.id.replace(/\s+/g, "-").toLowerCase()}`}
                    className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="px-2 py-0.5 font-bold bg-[#1A1A1A] text-[#FBF9F5]">
                          {bill.id}
                        </span>
                        <span className="font-bold uppercase text-emerald-950 bg-emerald-100/70 px-2 py-0.5 border border-emerald-900/40">
                          {bill.status}
                        </span>
                      </div>

                      <div>
                        <h2 className="font-headline font-bold text-base text-[#1A1A1A] leading-snug">
                          {bill.title}
                        </h2>
                        {bill.sponsor && (
                          <div className="text-[11px] font-mono text-stone-700 flex items-center gap-1 mt-1">
                            <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Sponsor: {bill.sponsor}</span>
                          </div>
                        )}
                      </div>

                      {bill.oneLiner && (
                        <p className="text-xs font-serif text-stone-800 leading-relaxed">{bill.oneLiner}</p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-stone-300 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectBill(bill.id)}
                        id={`view-dir-analysis-${bill.id.replace(/\s+/g, "-").toLowerCase()}`}
                        className="flex-1 min-w-[130px] px-3 py-2 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-[11px] font-mono uppercase tracking-wider font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Read Summary</span>
                      </button>
                      {onAskAi && (
                        <button
                          type="button"
                          onClick={() => onAskAi(aiCtx)}
                          className="px-3 py-2 bg-[#FBF9F5] hover:bg-stone-200 text-[#1A1A1A] border border-[#1A1A1A] text-[11px] font-mono uppercase tracking-wider font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ask AI</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyBill(bill)}
                        aria-label={`Copy brief for ${bill.id}`}
                        className="px-2.5 py-2 bg-[#FBF9F5] hover:bg-stone-200 text-stone-800 border border-stone-400 text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        {copiedId === bill.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                            <span className="sr-only">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="sr-only">Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PANEL 2: CUSTOM BILL SUMMARIZER */}
      {activeTab === "summarizer" && (
        <div
          id="panel-custom-summarizer"
          role="tabpanel"
          aria-labelledby="tab-custom-summarizer"
          className="space-y-5"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCustomSummary();
            }}
            className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 space-y-4 shadow-xs"
          >
            <div>
              <h2 className="text-lg font-headline font-black text-[#1A1A1A]">
                Translate Any Legislative Draft into Plain English
              </h2>
              <p className="text-xs font-serif text-stone-700 mt-1">
                Paste statutory language, amendment excerpts, or a local ordinance below to generate a neutral purpose, key provisions, and citizen impact breakdown.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="custom-bill-title"
                className="block text-[11px] font-mono font-bold uppercase text-stone-700"
              >
                Bill Title or Citation (Optional)
              </label>
              <input
                id="custom-bill-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Local Municipal Grid Modernization Ordinance Sec. 104"
                disabled={customLoading}
                className="w-full px-3 py-2.5 bg-[#FBF9F5] border border-[#1A1A1A] text-sm text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="custom-bill-text"
                className="block text-[11px] font-mono font-bold uppercase text-stone-700"
              >
                Legislative Text or Excerpt
              </label>
              <textarea
                id="custom-bill-text"
                rows={6}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Paste legislative sections, bill clauses, or policy text here..."
                disabled={customLoading}
                className="w-full px-3 py-2.5 bg-[#FBF9F5] border border-[#1A1A1A] text-sm font-serif text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={customLoading || (!customTitle.trim() && !customText.trim())}
                className="px-5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:opacity-50 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                {customLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Translating Draft...</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" aria-hidden="true" />
                    <span>Generate Plain-Language Brief</span>
                  </>
                )}
              </button>

              {(customTitle || customText || customResult) && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomTitle("");
                    setCustomText("");
                    setCustomResult(null);
                    setCustomError(null);
                  }}
                  className="px-3 py-2 border border-stone-500 bg-[#FBF9F5] text-xs font-mono font-bold uppercase text-stone-800 hover:bg-stone-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Clear Form
                </button>
              )}
            </div>
          </form>

          {customError && (
            <div
              role="alert"
              className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-headline font-bold">Summarization Failed</h3>
                  <p className="text-xs font-serif mt-0.5">{customError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={runCustomSummary}
                className="px-3.5 py-2 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {customResult && (customResult.title || customResult.purpose || customResult.provisions || customResult.impact) && (
            <section
              aria-live="polite"
              aria-labelledby="custom-summary-result-title"
              className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-5 sm:p-6 space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
                    Plain-Language Translation
                  </p>
                  <h3
                    id="custom-summary-result-title"
                    className="text-xl font-headline font-black text-[#1A1A1A] mt-0.5"
                  >
                    {customResult.title || customTitle || "Custom Legislative Draft"}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCustomSummary}
                    className="px-3 py-1.5 border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    {copiedCustom ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>
                  {onAskAi && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(
                          buildBillAiContext({
                            id: "Custom Draft",
                            title: customResult.title || customTitle || "Custom Legislative Draft",
                            status: "Draft Translation",
                            summary: [customResult.purpose, customResult.provisions]
                              .filter(Boolean)
                              .join(" "),
                            impact: customResult.impact,
                            category: "Custom Legislation",
                          })
                        )
                      }
                      className="px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ask AI About Draft</span>
                    </button>
                  )}
                </div>
              </div>

              {customResult.purpose && (
                <div className="space-y-1">
                  <h4 className="text-xs font-mono font-bold uppercase text-stone-700">Main Purpose</h4>
                  <p className="text-sm font-serif text-[#1A1A1A] leading-relaxed">{customResult.purpose}</p>
                </div>
              )}

              {customResult.provisions && (
                <div className="bg-[#F5F2EA] border border-stone-400 p-3.5 space-y-1">
                  <h4 className="text-xs font-mono font-bold uppercase text-stone-700">Key Provisions</h4>
                  <p className="text-sm font-serif text-stone-900 leading-relaxed">{customResult.provisions}</p>
                </div>
              )}

              {customResult.impact && (
                <div className="bg-[#F5F2EA] border-l-4 border-[#1A1A1A] p-3.5 space-y-1">
                  <h4 className="text-xs font-mono font-bold uppercase text-stone-700">Potential Impact</h4>
                  <p className="text-sm font-serif text-stone-900 leading-relaxed">{customResult.impact}</p>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
