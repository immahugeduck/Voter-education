import React, { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Search,
  BookOpen,
  User,
  Loader2,
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { SearchedBill } from "../types";
import { getFirebaseBaseline } from "../services/firebaseBackupService";
import FirebaseBaselineBackupCard from "./FirebaseBaselineBackupCard";

interface PlainLanguageDirectoryProps {
  onSelectBill: (id: string) => void;
}

export default function PlainLanguageDirectory({ onSelectBill }: PlainLanguageDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [bills, setBills] = useState<SearchedBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performSearch = useCallback(async (queryText: string) => {
    try {
      setLoading(true);
      setError(null);
      const resp = await fetch(`/api/legislation/search?q=${encodeURIComponent(queryText)}`);
      if (resp.ok) {
        const data = await resp.json();
        if (data && Array.isArray(data.data) && data.data.length > 0) {
          const parsed: SearchedBill[] = data.data
            .filter((item: any) => Boolean(item?.id || item?.billId))
            .map((item: any) => ({
              id: String(item.id || item.billId),
              title: item.title || item.officialTitle || `Legislation ${item.id || item.billId}`,
              sponsor: item.sponsor || item.sponsorName || "119th Congress Sponsor",
              status: item.status || item.outcome || "Active Review",
              oneLiner: item.oneLiner || item.synopsis || "",
              category: item.category
            }));
          if (parsed.length > 0) {
            setBills(parsed);
            return;
          }
        }
      }

      // Fallback to Firebase baseline archive if live search returns empty
      const fbBaseline = await getFirebaseBaseline<any>("accomplishments");
      if (fbBaseline && fbBaseline.length > 0) {
        const filtered = queryText.trim()
          ? fbBaseline.filter(
              (b: any) =>
                (b.title || "").toLowerCase().includes(queryText.toLowerCase()) ||
                (b.id || "").toLowerCase().includes(queryText.toLowerCase()) ||
                (b.synopsis || "").toLowerCase().includes(queryText.toLowerCase())
            )
          : fbBaseline;

        const parsed: SearchedBill[] = (filtered.length ? filtered : fbBaseline)
          .filter((item: any) => Boolean(item?.id || item?.billId))
          .map((item: any) => ({
            id: String(item.id || item.billId),
            title: item.title || item.officialTitle || `Legislation ${item.id || item.billId}`,
            sponsor: item.sponsor || item.sponsorName || "119th Congress Sponsor",
            status: item.status || item.outcome || "Active Review",
            oneLiner: item.oneLiner || item.synopsis || "",
            category: item.category
          }));
        setBills(parsed);
        return;
      }

      setBills([]);
    } catch (err: any) {
      console.warn("Legislation directory search notice:", err);
      const fbBaseline = await getFirebaseBaseline<any>("accomplishments").catch(() => null);
      if (fbBaseline && fbBaseline.length > 0) {
        const parsed: SearchedBill[] = fbBaseline
          .filter((item: any) => Boolean(item?.id || item?.billId))
          .map((item: any) => ({
            id: String(item.id || item.billId),
            title: item.title || item.officialTitle || `Legislation ${item.id || item.billId}`,
            sponsor: item.sponsor || item.sponsorName || "119th Congress Sponsor",
            status: item.status || item.outcome || "Active Review",
            oneLiner: item.oneLiner || item.synopsis || "",
            category: item.category
          }));
        setBills(parsed);
      } else {
        setError(err?.message || "Unable to search the 119th Congress bill directory.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(searchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, performSearch]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    performSearch(searchQuery);
  }

  return (
    <div className="space-y-6">
      <FirebaseBaselineBackupCard
        compact
        className="mb-4"
        onBackupComplete={() => performSearch(searchQuery)}
      />

      {/* Search Header */}
      <section
        aria-labelledby="bills-directory-heading"
        className="bg-[#FAF7F0] rounded-none border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs"
      >
        <div className="border-b border-stone-300 pb-3">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
            119th Congress Legislative Docket
          </p>
          <h2
            id="bills-directory-heading"
            className="text-xl sm:text-2xl font-headline font-black text-[#1A1A1A] flex items-center gap-2 mt-1"
          >
            <FileText className="h-5 w-5 text-[#1A1A1A]" aria-hidden="true" />
            <span>Bills &amp; Summaries Directory</span>
          </h2>
          <p className="text-stone-700 text-xs mt-1 leading-relaxed">
            Search active 119th Congress bills by keyword, sponsor, or bill number. Select any measure to read an unbiased summary with legislative context, potential outcomes, pros and cons, and ask follow-up questions with AI.
          </p>
        </div>

        {/* Input bar */}
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="bills-directory-search" className="sr-only">
            Search bills by keyword, sponsor, or bill number
          </label>
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-500">
              <Search className="h-4 w-4" aria-hidden="true" />
            </span>
            <input
              id="bills-directory-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by keyword, sponsor, or bill number (e.g., S. 5104, H.R. 7005, energy, veterans)..."
              className="w-full pl-9 pr-4 py-2.5 bg-[#FBF9F5] border border-[#1A1A1A] rounded-none text-sm text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            />
          </div>
          <button
            type="submit"
            id="directory-search-submit"
            disabled={loading}
            className="px-5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:opacity-60 text-[#FBF9F5] font-mono font-bold uppercase tracking-wider text-xs rounded-none transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
          >
            Search Bills
          </button>
        </form>

        {/* Quick Lookup Topics */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-1">
          <span className="text-[11px] text-stone-600 font-mono uppercase">Quick Topics:</span>
          {["Insulin & PBM Reform", "Grid Reliability", "Veterans Benefits", "Frontier AI Safety"].map(
            (tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSearchQuery(tag);
                  performSearch(tag);
                }}
                className="px-2.5 py-1 bg-[#F5F2EA] hover:bg-stone-200 text-[#1A1A1A] text-[11px] font-mono border border-stone-400 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
              >
                {tag}
              </button>
            )
          )}
        </div>
      </section>

      {/* Directory Grid */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center p-16 space-y-3 bg-[#FAF7F0] rounded-none border-2 border-[#1A1A1A]"
        >
          <Loader2 className="h-7 w-7 text-[#1A1A1A] animate-spin" aria-hidden="true" />
          <span className="text-xs font-mono uppercase tracking-wider text-stone-700">
            Searching 119th Congress legislative records...
          </span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-6 bg-red-950/5 border-2 border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-red-950">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-bold text-sm">Directory Search Error</h3>
              <p className="text-xs mt-1">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => performSearch(searchQuery)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase font-bold border border-red-900 bg-[#FBF9F5] text-red-950 hover:bg-red-950 hover:text-[#FBF9F5] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : bills.length === 0 ? (
        <div className="p-10 bg-[#FAF7F0] border-2 border-[#1A1A1A] text-center space-y-3">
          <p className="text-sm text-stone-700">
            No bills matched your search query. Try a broader topic or clear the search filter.
          </p>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                performSearch("");
              }}
              className="px-3.5 py-1.5 text-xs font-mono uppercase font-bold border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 cursor-pointer"
            >
              Show Recent Bills
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bills.map((bill) => (
            <article
              key={bill.id}
              id={`dir-card-${bill.id.replace(/\s+/g, "-").toLowerCase()}`}
              className="bg-[#FBF9F5] border-2 border-[#1A1A1A] p-5 rounded-none flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 text-xs font-mono font-bold bg-[#1A1A1A] text-[#FBF9F5]">
                    {bill.id}
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-emerald-900 bg-emerald-950/10 px-2 py-0.5 border border-emerald-900/40">
                    {bill.status}
                  </span>
                </div>

                <div>
                  <h3 className="font-headline font-bold text-base text-[#1A1A1A] leading-snug">
                    {bill.title}
                  </h3>
                  {bill.sponsor && (
                    <div className="text-[11px] font-mono text-stone-600 flex items-center gap-1 mt-1">
                      <User className="h-3 w-3" aria-hidden="true" />
                      <span>Sponsor: {bill.sponsor}</span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-stone-800 leading-relaxed">{bill.oneLiner}</p>
              </div>

              <div className="pt-3 border-t border-stone-300 flex items-center justify-between gap-2">
                {bill.category ? (
                  <span className="text-[10px] font-mono text-stone-600 uppercase tracking-wider font-semibold">
                    {bill.category}
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => onSelectBill(bill.id)}
                  id={`view-dir-analysis-${bill.id.replace(/\s+/g, "-").toLowerCase()}`}
                  className="px-3.5 py-2 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-xs font-mono uppercase tracking-wider font-bold rounded-none transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Summary &amp; Ask AI</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
