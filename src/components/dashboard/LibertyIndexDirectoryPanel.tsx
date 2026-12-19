import React, { useEffect, useMemo, useState } from "react";
import {
  Users,
  Search,
  Star,
  RefreshCw,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Copy,
  Check,
  Award,
} from "lucide-react";
import { AiInquiryContext, LegislatorScorecard } from "../../types";
import {
  STATE_NAMES,
  getInitials,
  getPartyBadgeClasses,
  getPartyFullName,
} from "../state-briefing/constants";
import { buildLegislatorAiContext } from "../../utils/aiContextBuilders";

interface LibertyIndexDirectoryPanelProps {
  legislators: LegislatorScorecard[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  onInspectLegislator: (leg: LegislatorScorecard) => void;
  onSelectBill: (billId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
  defaultStateFilter?: string;
}

const ITEMS_PER_PAGE = 12;

export default function LibertyIndexDirectoryPanel({
  legislators,
  loading,
  error,
  onRetry,
  followedLegislators,
  toggleFollowLegislator,
  onInspectLegislator,
  onSelectBill,
  onAskAi,
  defaultStateFilter = "ALL",
}: LibertyIndexDirectoryPanelProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [chamberFilter, setChamberFilter] = useState<"ALL" | "House" | "Senate">("ALL");
  const [partyFilter, setPartyFilter] = useState<"ALL" | "D" | "R" | "I">("ALL");
  const [stateFilter, setStateFilter] = useState<string>(defaultStateFilter);
  const [sortFilter, setSortFilter] = useState<"NAME" | "BEST_GRADE" | "WORST_GRADE" | "ATTENDANCE">("BEST_GRADE");
  const [page, setPage] = useState<number>(1);
  const [expandedVotes, setExpandedVotes] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredLegislators = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return legislators
      .filter((l) => {
        const matchesSearch =
          !q ||
          l.name.toLowerCase().includes(q) ||
          l.id.toLowerCase().includes(q) ||
          (STATE_NAMES[l.state] || l.state).toLowerCase().includes(q);
        const matchesChamber = chamberFilter === "ALL" || l.chamber === chamberFilter;
        const matchesParty = partyFilter === "ALL" || l.party === partyFilter;
        const matchesState = stateFilter === "ALL" || l.state === stateFilter;
        return matchesSearch && matchesChamber && matchesParty && matchesState;
      })
      .sort((a, b) => {
        if (sortFilter === "BEST_GRADE") {
          return (b.libertyProsperityIndex?.overallScore ?? 0) - (a.libertyProsperityIndex?.overallScore ?? 0);
        }
        if (sortFilter === "WORST_GRADE") {
          return (a.libertyProsperityIndex?.overallScore ?? 0) - (b.libertyProsperityIndex?.overallScore ?? 0);
        }
        if (sortFilter === "ATTENDANCE") {
          return b.attendanceRate - a.attendanceRate;
        }
        return a.name.localeCompare(b.name);
      });
  }, [legislators, searchTerm, chamberFilter, partyFilter, stateFilter, sortFilter]);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, chamberFilter, partyFilter, stateFilter, sortFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLegislators.length / ITEMS_PER_PAGE));
  const paginated = filteredLegislators.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const resetFilters = () => {
    setSearchTerm("");
    setChamberFilter("ALL");
    setPartyFilter("ALL");
    setStateFilter("ALL");
    setSortFilter("BEST_GRADE");
  };

  const handleCopy = (leg: LegislatorScorecard) => {
    const ctx = buildLegislatorAiContext(leg);
    if (ctx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopiedId(leg.id);
      setTimeout(() => setCopiedId((prev) => (prev === leg.id ? null : prev)), 2000);
    }
  };

  return (
    <section aria-labelledby="liberty-directory-heading" className="space-y-6">
      {/* Filter Masthead */}
      <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
              Non-Partisan Constitutional &amp; Constituent Accountability
            </p>
            <h2
              id="liberty-directory-heading"
              className="text-lg font-headline font-black text-[#1A1A1A] flex items-center gap-2 mt-0.5"
            >
              <Award className="h-5 w-5 text-amber-800 shrink-0" aria-hidden="true" />
              <span>Liberty &amp; Prosperity Index Directory</span>
            </h2>
            <p className="text-xs font-serif text-stone-700 mt-1">
              Search active 119th Congress members, inspect full scorecards, draft lawmakers to My Squad, or ask Sentinel AI.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono font-bold text-[#1A1A1A] bg-[#F5F2EA] border border-stone-400 px-3 py-1.5 tabular-nums">
              {filteredLegislators.length} of {legislators.length} members
            </span>
            <button
              type="button"
              onClick={onRetry}
              disabled={loading}
              aria-label="Reload congressional directory"
              className="p-2 border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="dir-search" className="block text-[10px] font-mono font-bold uppercase text-stone-700 mb-1">
              Search Lawmaker or Bioguide ID
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-600" aria-hidden="true" />
              <input
                id="dir-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="e.g., Thune, Jeffries, Texas..."
                className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dir-chamber" className="block text-[10px] font-mono font-bold uppercase text-stone-700 mb-1">
              Chamber
            </label>
            <select
              id="dir-chamber"
              value={chamberFilter}
              onChange={(e) => setChamberFilter(e.target.value as "ALL" | "House" | "Senate")}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              <option value="ALL">All Chambers</option>
              <option value="Senate">U.S. Senate</option>
              <option value="House">U.S. House</option>
            </select>
          </div>

          <div>
            <label htmlFor="dir-party" className="block text-[10px] font-mono font-bold uppercase text-stone-700 mb-1">
              Party
            </label>
            <select
              id="dir-party"
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value as "ALL" | "D" | "R" | "I")}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              <option value="ALL">All Parties</option>
              <option value="R">Republican (R)</option>
              <option value="D">Democratic (D)</option>
              <option value="I">Independent (I)</option>
            </select>
          </div>

          <div>
            <label htmlFor="dir-state" className="block text-[10px] font-mono font-bold uppercase text-stone-700 mb-1">
              State
            </label>
            <select
              id="dir-state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              <option value="ALL">All 50 States</option>
              {Object.entries(STATE_NAMES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dir-sort" className="block text-[10px] font-mono font-bold uppercase text-stone-700 mb-1">
              Sort By
            </label>
            <select
              id="dir-sort"
              value={sortFilter}
              onChange={(e) =>
                setSortFilter(e.target.value as "NAME" | "BEST_GRADE" | "WORST_GRADE" | "ATTENDANCE")
              }
              className="w-full px-2.5 py-2 text-xs font-mono bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              <option value="BEST_GRADE">Highest Index Score</option>
              <option value="WORST_GRADE">Lowest Index Score</option>
              <option value="ATTENDANCE">Floor Attendance</option>
              <option value="NAME">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Loading / Error / Empty / Cards */}
      {loading && legislators.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FAF7F0] border-2 border-[#1A1A1A] py-16 text-center space-y-2 text-stone-700"
        >
          <RefreshCw className="h-7 w-7 animate-spin mx-auto text-[#1A1A1A]" aria-hidden="true" />
          <p className="text-xs font-mono uppercase tracking-wider font-bold">
            Loading 119th Congress Liberty &amp; Prosperity Index roster...
          </p>
        </div>
      ) : error && legislators.length === 0 ? (
        <div
          role="alert"
          className="p-5 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-headline font-bold">Directory Load Error</h3>
              <p className="text-xs font-serif mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Retry
          </button>
        </div>
      ) : paginated.length === 0 ? (
        <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-10 text-center space-y-3">
          <Users className="h-8 w-8 text-stone-600 mx-auto" aria-hidden="true" />
          <p className="text-sm font-headline font-bold text-[#1A1A1A]">No lawmakers match your active filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 bg-[#1A1A1A] text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Reset Directory Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {paginated.map((leg) => {
              const isFollowed = followedLegislators.includes(leg.id);
              const isExpanded = Boolean(expandedVotes[leg.id]);
              const lpi = leg.libertyProsperityIndex;
              return (
                <article
                  key={leg.id}
                  className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-3">
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        {leg.imageUrl ? (
                          <img
                            src={leg.imageUrl}
                            alt={`Portrait of ${leg.name}`}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="w-12 h-14 object-cover border border-[#1A1A1A] bg-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-14 border border-[#1A1A1A] bg-stone-200 flex items-center justify-center font-mono text-xs font-bold text-stone-800 shrink-0">
                            {getInitials(leg.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onInspectLegislator(leg)}
                            className="text-left text-base font-headline font-black text-[#1A1A1A] hover:underline leading-tight block truncate w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            {leg.name}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase border ${getPartyBadgeClasses(
                                leg.party
                              )}`}
                            >
                              {getPartyFullName(leg.party)}
                            </span>
                            <span className="text-[11px] font-mono text-stone-700">
                              {leg.chamber} · {leg.state}
                            </span>
                          </div>
                        </div>
                      </div>

                      {lpi && (
                        <div className="text-right shrink-0 border border-[#1A1A1A] bg-[#F5F2EA] px-2 py-1">
                          <div className="text-[9px] font-mono uppercase text-stone-600">Index</div>
                          <div className="text-sm font-mono font-black text-[#1A1A1A] tabular-nums">
                            {lpi.grade} · {lpi.overallScore}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Key Stats */}
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#F5F2EA] border border-stone-400 p-2">
                      <div>
                        <div className="text-[10px] font-mono uppercase text-stone-600">Attend.</div>
                        <div className="text-xs font-mono font-bold text-[#1A1A1A] tabular-nums">
                          {leg.attendanceRate}%
                        </div>
                      </div>
                      <div className="border-x border-stone-300">
                        <div className="text-[10px] font-mono uppercase text-stone-600">Sponsored</div>
                        <div className="text-xs font-mono font-bold text-[#1A1A1A] tabular-nums">
                          {leg.billsSponsored}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase text-stone-600">Cospons.</div>
                        <div className="text-xs font-mono font-bold text-[#1A1A1A] tabular-nums">
                          {leg.billsCosponsored}
                        </div>
                      </div>
                    </div>

                    {lpi?.summary && (
                      <p className="text-xs font-serif text-stone-800 line-clamp-2 leading-relaxed">
                        {lpi.summary}
                      </p>
                    )}

                    {/* Expandable Recent Votes Preview */}
                    {Array.isArray(leg.votingHistory) && leg.votingHistory.length > 0 && (
                      <div className="border-t border-stone-300 pt-2">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedVotes((prev) => ({ ...prev, [leg.id]: !prev[leg.id] }))
                          }
                          className="w-full flex items-center justify-between text-[11px] font-mono font-bold uppercase text-stone-700 hover:text-[#1A1A1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          <span>Recent Votes ({leg.votingHistory.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        {isExpanded && (
                          <ul className="mt-2 space-y-1.5">
                            {leg.votingHistory.slice(0, 3).map((v, idx) => (
                              <li
                                key={`${v.billId}-${idx}`}
                                className="flex items-center justify-between gap-2 text-[11px] bg-[#F5F2EA] border border-stone-300 p-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectBill(v.billId)}
                                  className="text-left font-mono font-bold text-[#1A1A1A] hover:underline truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                                >
                                  {v.billId}: {v.billTitle}
                                </button>
                                <span
                                  className={`font-mono font-bold uppercase shrink-0 ${
                                    v.vote.toLowerCase() === "yea"
                                      ? "text-emerald-900"
                                      : v.vote.toLowerCase() === "nay"
                                      ? "text-rose-900"
                                      : "text-stone-700"
                                  }`}
                                >
                                  {v.vote}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="pt-2 border-t border-stone-300 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onInspectLegislator(leg)}
                      className="flex-1 px-2.5 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[11px] font-mono font-bold uppercase tracking-wider text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      Scorecard
                    </button>
                    <button
                      type="button"
                      aria-pressed={isFollowed}
                      onClick={() => toggleFollowLegislator(leg.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase border inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                        isFollowed
                          ? "bg-amber-100 text-amber-950 border-amber-900"
                          : "bg-[#FBF9F5] text-[#1A1A1A] border-[#1A1A1A] hover:bg-stone-200"
                      }`}
                    >
                      <Star
                        className={`h-3 w-3 ${isFollowed ? "fill-amber-700 text-amber-700" : ""}`}
                        aria-hidden="true"
                      />
                      <span>{isFollowed ? "Squad" : "Draft"}</span>
                    </button>
                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() => onAskAi(buildLegislatorAiContext(leg))}
                        aria-label={`Ask Sentinel AI about ${leg.name}`}
                        className="px-2 py-1.5 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only sm:not-sr-only">AI</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(leg)}
                      aria-label={`Copy summary for ${leg.name}`}
                      className="p-1.5 bg-[#FBF9F5] text-stone-800 border border-stone-400 hover:border-[#1A1A1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      {copiedId === leg.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <nav
              aria-label="Directory pagination"
              className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF7F0] border-2 border-[#1A1A1A] px-4 py-3"
            >
              <span className="text-xs font-mono text-stone-700 tabular-nums">
                Page {page} of {totalPages} ({filteredLegislators.length} lawmakers)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 text-xs font-mono font-bold uppercase border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 text-xs font-mono font-bold uppercase border border-[#1A1A1A] bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
