import React, { useMemo, useState } from "react";
import {
  BookmarkCheck,
  RefreshCw,
  Star,
  ChevronRight,
  Layers,
  CalendarDays,
  Bell,
  AlertTriangle,
  MessageSquare,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import {
  Accomplishment,
  AiInquiryContext,
  LegislativeSession,
  LegislatorScorecard,
  UpcomingVoteAlert,
} from "../../types";
import {
  buildAccomplishmentAiContext,
  buildAlertAiContext,
  buildSessionAiContext,
} from "../../utils/aiContextBuilders";

const STANDING_COMMITTEES = [
  {
    id: "senate-foreign",
    name: "Senate Committee on Foreign Relations",
    chamber: "Senate",
    desc: "Oversees foreign policy, treaty reviews, State Department ambassadors, and foreign assistance programs.",
    tags: ["Foreign Policy", "Treaties"],
  },
  {
    id: "senate-finance",
    name: "Senate Committee on Finance",
    chamber: "Senate",
    desc: "Governs federal taxation, customs, trade tariffs, Medicare/Medicaid oversight, and Social Security.",
    tags: ["Taxation", "Trade"],
  },
  {
    id: "house-appropriations",
    name: "House Committee on Appropriations",
    chamber: "House",
    desc: "Drafts legislation allocating federal discretionary funds to executive agencies and emergency directives.",
    tags: ["Appropriations", "Budget"],
  },
  {
    id: "house-judiciary",
    name: "House Committee on the Judiciary",
    chamber: "House",
    desc: "Covers constitutional questions, federal court administration, antitrust statutes, and civil liberties.",
    tags: ["Constitutional Law", "Oversight"],
  },
  {
    id: "senate-armed",
    name: "Senate Committee on Armed Services",
    chamber: "Senate",
    desc: "Handles defense budget authorizations (NDAA), strategic deterrence, and armed forces readiness.",
    tags: ["National Defense", "NDAA"],
  },
  {
    id: "house-commerce",
    name: "House Committee on Energy and Commerce",
    chamber: "House",
    desc: "Broad jurisdiction covering telecom, public health programs, consumer protection, and energy infrastructure.",
    tags: ["Energy", "Public Health"],
  },
];

interface AccomplishmentsAndSessionsPanelProps {
  accomplishments: Accomplishment[];
  sessions: LegislativeSession[];
  alerts: UpcomingVoteAlert[];
  legislators: LegislatorScorecard[];
  watchlist: string[];
  toggleWatchlist: (id: string) => void;
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  onSelectBill: (id: string) => void;
  onInspectLegislator?: (leg: LegislatorScorecard) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
}

export default function AccomplishmentsAndSessionsPanel({
  accomplishments,
  sessions,
  alerts,
  legislators,
  watchlist,
  toggleWatchlist,
  followedLegislators,
  toggleFollowLegislator,
  onSelectBill,
  onInspectLegislator,
  onAskAi,
  loading,
  error,
  onRefresh,
}: AccomplishmentsAndSessionsPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [chamberFilter, setChamberFilter] = useState<"ALL" | "House" | "Senate">("ALL");
  const [selectedCommittee, setSelectedCommittee] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of accomplishments) {
      if (item.category) set.add(item.category);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [accomplishments]);

  const filteredAccomplishments = useMemo(() => {
    if (categoryFilter === "ALL") return accomplishments;
    return accomplishments.filter((a) => a.category === categoryFilter);
  }, [accomplishments, categoryFilter]);

  const filteredSessions = useMemo(() => {
    if (chamberFilter === "ALL") return sessions;
    return sessions.filter((s) => s.chamber.toLowerCase().includes(chamberFilter.toLowerCase()));
  }, [sessions, chamberFilter]);

  const committeeMembers = useMemo(() => {
    if (!selectedCommittee) return [];
    const normalized = selectedCommittee.toLowerCase();
    return legislators.filter((l) =>
      l.committees?.some((c) => c.toLowerCase().includes(normalized) || normalized.includes(c.toLowerCase()))
    );
  }, [legislators, selectedCommittee]);

  const copyBrief = (key: string, text?: string) => {
    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Columns: Accomplishments + Floor Sessions + Upcoming Vote Alerts */}
        <div className="lg:col-span-8 space-y-6">
          {/* Recent Accomplishments */}
          <section
            aria-labelledby="accomplishments-heading"
            className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
                  Enacted &amp; Floor-Advanced Legislation
                </p>
                <h2
                  id="accomplishments-heading"
                  className="text-lg font-headline font-black text-[#1A1A1A] flex items-center gap-2 mt-0.5"
                >
                  <BookmarkCheck className="h-5 w-5 text-amber-800 shrink-0" aria-hidden="true" />
                  <span>Recent Legislative Accomplishments</span>
                </h2>
                <p className="text-xs font-serif text-stone-700 mt-1">
                  Plain-language outcomes from the 119th Congress. Inspect any bill or hand it directly to Sentinel AI.
                </p>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="px-3 py-2 bg-[#1A1A1A] hover:bg-stone-800 disabled:opacity-50 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>{loading ? "Syncing..." : "Sync Live Data"}</span>
              </button>
            </div>

            {/* Category Filter */}
            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter legislation by category">
                {categories.map((cat) => {
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                        active
                          ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                          : "bg-[#F5F2EA] text-stone-800 border-stone-400 hover:border-[#1A1A1A]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Error State */}
            {error && accomplishments.length === 0 && (
              <div
                role="alert"
                className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                  <p className="text-xs font-serif">{error}</p>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="px-3 py-1.5 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Retry
                </button>
              </div>
            )}

            {/* List / Loading / Empty */}
            {loading && accomplishments.length === 0 ? (
              <div role="status" aria-live="polite" className="py-10 text-center space-y-2 text-stone-700">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto text-[#1A1A1A]" aria-hidden="true" />
                <p className="font-mono text-xs uppercase tracking-wider">Loading verified legislative actions...</p>
              </div>
            ) : filteredAccomplishments.length === 0 ? (
              <div className="py-10 text-center border border-stone-300 bg-[#F5F2EA] p-4 space-y-2">
                <p className="text-xs font-mono text-stone-700">
                  No legislative accomplishments match this filter.
                </p>
                {categoryFilter !== "ALL" && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("ALL")}
                    className="px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] text-xs font-mono font-bold uppercase cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    Show All Categories
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredAccomplishments.map((item) => {
                  const isSaved = watchlist.includes(item.id);
                  const aiCtx = buildAccomplishmentAiContext(item);
                  const copyId = `acc-${item.id}`;
                  return (
                    <article
                      key={item.id}
                      className="bg-[#F5F2EA] border border-[#1A1A1A] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-2 text-stone-700">
                          <span className="font-bold text-[#1A1A1A] bg-stone-300/80 px-1.5 py-0.5">
                            {item.id}
                          </span>
                          <span className="uppercase font-bold">{item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-900 font-bold uppercase">{item.outcome}</span>
                          {item.date && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{item.date}</span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleWatchlist(item.id)}
                          aria-pressed={isSaved}
                          aria-label={isSaved ? `Remove ${item.id} from watchlist` : `Bookmark ${item.id}`}
                          className={`p-1.5 border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                            isSaved
                              ? "bg-[#1A1A1A] text-amber-400 border-[#1A1A1A]"
                              : "bg-[#FBF9F5] border-stone-400 text-stone-700 hover:border-[#1A1A1A]"
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${isSaved ? "fill-amber-400" : ""}`} aria-hidden="true" />
                        </button>
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectBill(item.id)}
                          className="text-left text-base font-headline font-bold text-[#1A1A1A] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          {item.title}
                        </button>
                        <p className="text-xs font-serif text-stone-800 mt-1.5 leading-relaxed">
                          {item.synopsis}
                        </p>
                      </div>

                      {item.impact && (
                        <div className="bg-[#FAF7F0] p-2.5 border border-stone-400 text-xs font-serif text-stone-800">
                          <span className="font-mono font-bold text-[10px] uppercase text-[#1A1A1A] block mb-0.5">
                            Citizen Impact
                          </span>
                          {item.impact}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-300">
                        <button
                          type="button"
                          onClick={() => onSelectBill(item.id)}
                          className="px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          <span>Inspect Bill Brief</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {onAskAi && (
                          <button
                            type="button"
                            onClick={() => onAskAi(aiCtx)}
                            className="px-3 py-1.5 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ask AI</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyBrief(copyId, aiCtx.copyText)}
                          className="px-2.5 py-1.5 bg-[#FBF9F5] text-stone-800 border border-stone-400 hover:border-[#1A1A1A] text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Floor Sessions & Hearings */}
          <section
            aria-labelledby="floor-sessions-heading"
            className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
              <div>
                <h2
                  id="floor-sessions-heading"
                  className="text-base font-headline font-black text-[#1A1A1A] flex items-center gap-2"
                >
                  <CalendarDays className="h-4 w-4 text-amber-800 shrink-0" aria-hidden="true" />
                  <span>Scheduled Floor Sessions &amp; Hearings</span>
                </h2>
                <p className="text-xs font-serif text-stone-700 mt-0.5">
                  Chamber-filtered legislative docket across the House and Senate.
                </p>
              </div>
              <div className="flex items-center gap-1" role="group" aria-label="Filter floor sessions by chamber">
                {(["ALL", "House", "Senate"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    aria-pressed={chamberFilter === ch}
                    onClick={() => setChamberFilter(ch)}
                    className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase border cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                      chamberFilter === ch
                        ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                        : "bg-[#F5F2EA] text-stone-800 border-stone-400 hover:border-[#1A1A1A]"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            {filteredSessions.length === 0 ? (
              <p className="text-xs font-mono text-stone-600 bg-[#F5F2EA] border border-stone-300 p-4 text-center">
                No scheduled floor sessions matched for {chamberFilter === "ALL" ? "either chamber" : `the ${chamberFilter}`}.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredSessions.map((session, idx) => {
                  const aiCtx = buildSessionAiContext(session);
                  return (
                    <article
                      key={`${session.chamber}-${idx}`}
                      className="p-3.5 bg-[#F5F2EA] border border-[#1A1A1A] flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-stone-700">
                          <span className="font-bold uppercase text-[#1A1A1A]">{session.chamber}</span>
                          <span>
                            {session.date} · {session.time}
                          </span>
                        </div>
                        <h3 className="text-sm font-headline font-bold text-[#1A1A1A] leading-snug">
                          {session.topic}
                        </h3>
                        <p className="text-xs font-serif text-stone-800 leading-relaxed">
                          {session.details}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-stone-300 flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-stone-700">
                          Status: <strong className="text-[#1A1A1A]">{session.status}</strong>
                        </span>
                        {onAskAi && (
                          <button
                            type="button"
                            onClick={() => onAskAi(aiCtx)}
                            className="inline-flex items-center gap-1 font-bold uppercase text-amber-900 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>Ask AI</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Upcoming Vote Alerts */}
          <section
            aria-labelledby="vote-alerts-heading"
            className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
          >
            <div className="border-b-2 border-[#1A1A1A] pb-3">
              <h2
                id="vote-alerts-heading"
                className="text-base font-headline font-black text-[#1A1A1A] flex items-center gap-2"
              >
                <Bell className="h-4 w-4 text-rose-900 shrink-0" aria-hidden="true" />
                <span>Upcoming Floor Vote Alerts</span>
              </h2>
              <p className="text-xs font-serif text-stone-700 mt-0.5">
                Bills queued for upcoming floor consideration with plain-language context.
              </p>
            </div>

            {alerts.length === 0 ? (
              <p className="text-xs font-mono text-stone-600 bg-[#F5F2EA] border border-stone-300 p-4 text-center">
                No urgent upcoming floor vote alerts are currently posted.
              </p>
            ) : (
              <div className="space-y-3">
                {alerts.map((alert) => {
                  const aiCtx = buildAlertAiContext(alert);
                  const copyId = `alert-${alert.id}`;
                  return (
                    <article
                      key={alert.id}
                      className="p-4 bg-[#F5F2EA] border border-[#1A1A1A] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#1A1A1A] bg-stone-300/80 px-1.5 py-0.5">
                            {alert.billId}
                          </span>
                          <span className="font-bold uppercase text-rose-900">{alert.importance} Priority</span>
                        </div>
                        <span className="text-stone-700 font-bold">Scheduled: {alert.scheduledTime}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectBill(alert.billId)}
                        className="text-left text-sm font-headline font-bold text-[#1A1A1A] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        {alert.billTitle}
                      </button>
                      <p className="text-xs font-serif text-stone-800 leading-relaxed">{alert.plainSummary}</p>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-300">
                        <button
                          type="button"
                          onClick={() => onSelectBill(alert.billId)}
                          className="px-2.5 py-1 bg-[#1A1A1A] text-[#FBF9F5] text-[11px] font-mono font-bold uppercase tracking-wider cursor-pointer hover:bg-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          Inspect Bill
                        </button>
                        {onAskAi && (
                          <button
                            type="button"
                            onClick={() => onAskAi(aiCtx)}
                            className="px-2.5 py-1 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer hover:bg-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>Ask AI</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyBrief(copyId, aiCtx.copyText)}
                          className="px-2.5 py-1 bg-[#FBF9F5] text-stone-800 border border-stone-400 text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer hover:border-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          {copiedKey === copyId ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-800" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {alert.billUrl && (
                          <a
                            href={alert.billUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-auto text-[11px] font-mono font-bold uppercase text-stone-700 hover:text-[#1A1A1A] inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            <span>Congress.gov</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns: Key Standing Committees */}
        <aside className="lg:col-span-4 space-y-5" aria-labelledby="standing-committees-heading">
          <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 shadow-xs space-y-4">
            <div className="border-b-2 border-[#1A1A1A] pb-3">
              <h2
                id="standing-committees-heading"
                className="text-base font-headline font-black text-[#1A1A1A] flex items-center gap-2"
              >
                <Layers className="h-4 w-4 text-amber-800 shrink-0" aria-hidden="true" />
                <span>Key Standing Committees</span>
              </h2>
              <p className="text-xs font-serif text-stone-700 mt-1">
                Select a panel to inspect jurisdiction and members assigned in the 119th Congress roster.
              </p>
            </div>

            <div className="space-y-3">
              {STANDING_COMMITTEES.map((com) => {
                const isSelected = selectedCommittee === com.name;
                return (
                  <button
                    key={com.id}
                    type="button"
                    aria-expanded={isSelected}
                    onClick={() => setSelectedCommittee(isSelected ? null : com.name)}
                    className={`w-full p-3.5 border transition-colors cursor-pointer text-left space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                      isSelected
                        ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                        : "bg-[#F5F2EA] hover:bg-stone-200/70 text-[#1A1A1A] border-stone-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider">
                      <span className={isSelected ? "text-amber-400 font-bold" : "text-stone-600 font-bold"}>
                        {com.chamber} Jurisdiction
                      </span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 transition-transform ${isSelected ? "rotate-90 text-amber-400" : "text-stone-600"}`}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="text-xs font-headline font-bold leading-snug">{com.name}</h3>
                    <p className={`text-xs font-serif leading-relaxed ${isSelected ? "text-stone-300" : "text-stone-700"}`}>
                      {com.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedCommittee && (
            <div className="bg-[#1A1A1A] text-[#FBF9F5] border-2 border-[#1A1A1A] p-4 space-y-3">
              <div className="border-b border-stone-700 pb-2">
                <p className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest">
                  Matched Committee Members
                </p>
                <h3 className="text-sm font-headline font-bold text-[#FBF9F5] mt-0.5">{selectedCommittee}</h3>
              </div>
              {committeeMembers.length === 0 ? (
                <p className="text-xs font-mono text-stone-300 py-2">
                  No members in the loaded roster list this exact committee title.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {committeeMembers.map((member) => {
                    const drafted = followedLegislators.includes(member.id);
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 p-2 bg-stone-900 border border-stone-700"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectLegislator?.(member)}
                          className="text-left min-w-0 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                        >
                          <span className="text-xs font-bold text-[#FBF9F5] block truncate">{member.name}</span>
                          <span className="text-[10px] font-mono text-stone-300 uppercase">
                            {member.party}-{member.state} · {member.chamber}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={drafted}
                          onClick={() => toggleFollowLegislator(member.id)}
                          className={`px-2 py-1 text-[10px] font-mono font-bold uppercase cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                            drafted
                              ? "bg-amber-400 text-[#1A1A1A]"
                              : "bg-stone-800 text-stone-200 border border-stone-600 hover:bg-stone-700"
                          }`}
                        >
                          {drafted ? "In Squad" : "Draft"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
