import React, { useState, useEffect, useCallback } from "react";
import {
  BarChart3,
  CalendarDays,
  Bell,
  User,
  MapPin,
  Check,
  ArrowUpRight,
  Loader2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Clock,
  Layers,
  MessageSquare,
  Copy,
} from "lucide-react";
import {
  AiInquiryContext,
  RollCallVote,
  LegislativeSession,
  UpcomingVoteAlert,
  LegislatorScorecard,
} from "../types";
import FirebaseBaselineBackupCard from "./FirebaseBaselineBackupCard";
import {
  getFirebaseBaseline,
  saveFirebaseBaseline,
  getLastPulledLocalSnapshot,
  saveLastPulledLocalSnapshot,
} from "../services/firebaseBackupService";
import {
  buildAlertAiContext,
  buildSessionAiContext,
  buildVoteAiContext,
} from "../utils/aiContextBuilders";

interface RollCallVotesViewProps {
  votes: RollCallVote[];
  onRefreshVotes: () => void;
  isLoadingVotes: boolean;
  sessions: LegislativeSession[];
  onRefreshSessions: () => void;
  isLoadingSessions: boolean;
  defaultSubTab?: "upcoming-debates" | "upcoming-votes" | "completed-votes";
  onAskAi?: (ctx: AiInquiryContext) => void;
  onSelectBill?: (billId: string) => void;
}

export default function RollCallVotesView({
  votes,
  onRefreshVotes,
  isLoadingVotes,
  sessions,
  onRefreshSessions,
  isLoadingSessions,
  defaultSubTab = "upcoming-votes",
  onAskAi,
  onSelectBill,
}: RollCallVotesViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    "upcoming-debates" | "upcoming-votes" | "completed-votes"
  >(defaultSubTab);

  useEffect(() => {
    if (defaultSubTab) {
      setActiveSubTab(defaultSubTab);
    }
  }, [defaultSubTab]);

  const [alerts, setAlerts] = useState<UpcomingVoteAlert[]>([]);
  const [legislators, setLegislators] = useState<LegislatorScorecard[]>([]);
  const [selectedLegId, setSelectedLegId] = useState<string>("");
  const [isLoadingAlerts, setIsLoadingAlerts] = useState<boolean>(true);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [userNotifications, setUserNotifications] = useState<Record<string, boolean>>({});
  const [sessionNotifications, setSessionNotifications] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchAlertsAndLegs = useCallback(async () => {
    try {
      setIsLoadingAlerts(true);
      setAlertsError(null);

      try {
        const resAlerts = await fetch("/api/legislation/alerts");
        if (resAlerts.ok) {
          const alertsJson = await resAlerts.json();
          const isStatic = alertsJson?.source === "cache" || alertsJson?.source === "fallback";
          if (isStatic) {
            const fbAlerts = await getFirebaseBaseline<UpcomingVoteAlert>("alerts");
            if (fbAlerts && fbAlerts.length > 0) {
              setAlerts(fbAlerts);
            } else if (Array.isArray(alertsJson.data)) {
              setAlerts(alertsJson.data);
            }
          } else if (Array.isArray(alertsJson?.data) && alertsJson.data.length > 0) {
            setAlerts(alertsJson.data);
            saveFirebaseBaseline("alerts", alertsJson.data, alertsJson.source || "client_sync");
          }
        } else {
          const fbAlerts = await getFirebaseBaseline<UpcomingVoteAlert>("alerts");
          if (fbAlerts && fbAlerts.length > 0) {
            setAlerts(fbAlerts);
          } else {
            setAlertsError(`Upcoming vote alerts returned HTTP ${resAlerts.status}.`);
          }
        }
      } catch (err: unknown) {
        const fbAlerts = await getFirebaseBaseline<UpcomingVoteAlert>("alerts").catch(() => null);
        if (fbAlerts && fbAlerts.length > 0) {
          setAlerts(fbAlerts);
        } else {
          setAlertsError(err instanceof Error ? err.message : "Could not load upcoming vote alerts.");
        }
      }

      const resLegs = await fetch("/api/legislation/legislators");
      if (resLegs.ok) {
        const legsJson = await resLegs.json();
        if (Array.isArray(legsJson?.data) && legsJson.data.length > 0) {
          setLegislators(legsJson.data);
          saveLastPulledLocalSnapshot("legislators", legsJson.data);
          setSelectedLegId((prev) =>
            prev && legsJson.data.some((l: LegislatorScorecard) => l.id === prev)
              ? prev
              : legsJson.data[0].id
          );
        }
      } else {
        const cachedLegs = getLastPulledLocalSnapshot<LegislatorScorecard[]>("legislators");
        if (cachedLegs && cachedLegs.length > 0) {
          setLegislators(cachedLegs);
          setSelectedLegId((prev) => prev || cachedLegs[0].id);
        }
      }
    } finally {
      setIsLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    fetchAlertsAndLegs();
  }, [fetchAlertsAndLegs]);

  const selectedLeg = legislators.find((l) => l.id === selectedLegId);

  const toggleNotification = (id: string) => {
    setUserNotifications((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleCopy = (key: string, text?: string) => {
    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  const handleRefreshActiveTab = () => {
    if (activeSubTab === "completed-votes") {
      onRefreshVotes();
    } else if (activeSubTab === "upcoming-debates") {
      onRefreshSessions();
    } else {
      fetchAlertsAndLegs();
    }
  };

  const isTabLoading =
    activeSubTab === "completed-votes"
      ? isLoadingVotes
      : activeSubTab === "upcoming-debates"
      ? isLoadingSessions
      : isLoadingAlerts;

  return (
    <div className="space-y-6 relative">
      {/* Header Masthead */}
      <header className="bg-[#FAF7F0] border-y-4 border-double border-[#1A1A1A] p-5 sm:p-6 shadow-xs space-y-2">
        <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-stone-700">
          119th Congress Chamber Floor Desk
        </p>
        <h1 className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] flex items-center gap-2.5">
          <BarChart3 className="h-6 w-6 text-amber-800 shrink-0" aria-hidden="true" />
          <span>Floor Activity, Debates &amp; Roll-Call Votes</span>
        </h1>
        <p className="text-stone-700 text-xs sm:text-sm font-serif max-w-3xl leading-relaxed">
          Track scheduled floor votes, committee debates, and completed bipartisan roll calls. Click <strong className="text-[#1A1A1A]">Ask AI</strong> or <strong className="text-[#1A1A1A]">Copy</strong> on any record to analyze it in Sentinel AI.
        </p>
      </header>

      {/* Firebase Baseline Resilience */}
      <FirebaseBaselineBackupCard onBackupComplete={onRefreshVotes} />

      {/* Accessible Tabs & Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
        <div
          role="tablist"
          aria-label="Congressional floor activity sections"
          className="flex flex-wrap bg-[#FAF7F0] p-1 border-2 border-[#1A1A1A] gap-1 self-start"
        >
          <button
            id="tab-upcoming-votes"
            type="button"
            role="tab"
            aria-selected={activeSubTab === "upcoming-votes"}
            aria-controls="panel-upcoming-votes"
            onClick={() => setActiveSubTab("upcoming-votes")}
            className={`px-3 sm:px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              activeSubTab === "upcoming-votes"
                ? "bg-[#1A1A1A] text-[#FBF9F5]"
                : "text-stone-800 hover:bg-stone-200"
            }`}
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upcoming Votes</span>
          </button>

          <button
            id="tab-upcoming-debates"
            type="button"
            role="tab"
            aria-selected={activeSubTab === "upcoming-debates"}
            aria-controls="panel-upcoming-debates"
            onClick={() => setActiveSubTab("upcoming-debates")}
            className={`px-3 sm:px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              activeSubTab === "upcoming-debates"
                ? "bg-[#1A1A1A] text-[#FBF9F5]"
                : "text-stone-800 hover:bg-stone-200"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Debates &amp; Hearings</span>
          </button>

          <button
            id="tab-completed-votes"
            type="button"
            role="tab"
            aria-selected={activeSubTab === "completed-votes"}
            aria-controls="panel-completed-votes"
            onClick={() => setActiveSubTab("completed-votes")}
            className={`px-3 sm:px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              activeSubTab === "completed-votes"
                ? "bg-[#1A1A1A] text-[#FBF9F5]"
                : "text-stone-800 hover:bg-stone-200"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Completed Roll Calls</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleRefreshActiveTab}
          disabled={isTabLoading}
          className="self-start sm:self-auto px-3.5 py-2 bg-[#FBF9F5] border border-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 text-[#1A1A1A] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isTabLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>{isTabLoading ? "Syncing..." : "Refresh Feed"}</span>
        </button>
      </div>

      {/* Subview Content */}
      {isTabLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center p-16 space-y-3 bg-[#FAF7F0] border-2 border-[#1A1A1A]"
        >
          <Loader2 className="h-7 w-7 text-[#1A1A1A] animate-spin" aria-hidden="true" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700">
            Retrieving live congressional floor records...
          </span>
        </div>
      ) : (
        <div id="unified-votes-container">
          {/* SUBVIEW A: UPCOMING VOTES */}
          {activeSubTab === "upcoming-votes" && (
            <div
              id="panel-upcoming-votes"
              role="tabpanel"
              aria-labelledby="tab-upcoming-votes"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              <div className="lg:col-span-8 space-y-4">
                <h2 className="text-xs font-mono font-bold text-stone-700 uppercase tracking-widest">
                  Upcoming Scheduled Floor Votes
                </h2>

                {alertsError && alerts.length === 0 ? (
                  <div
                    role="alert"
                    className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
                  >
                    <p className="text-xs font-serif">{alertsError}</p>
                    <button
                      type="button"
                      onClick={fetchAlertsAndLegs}
                      className="px-3 py-1.5 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="p-10 text-center bg-[#FAF7F0] border-2 border-[#1A1A1A] text-stone-700 font-mono text-xs">
                    No active scheduled upcoming votes on the docket right now.
                  </div>
                ) : (
                  alerts.map((alert) => {
                    const predictionObj = alert.predictedVotes?.find(
                      (v) => v.legislatorId === selectedLegId
                    );
                    const isNotified = Boolean(userNotifications[alert.id]);
                    const aiCtx = buildAlertAiContext(alert);
                    const copyId = `rc-alert-${alert.id}`;

                    return (
                      <article
                        key={alert.id}
                        id={`alert-card-${alert.billId.replace(/\s+/g, "-").toLowerCase()}`}
                        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] shadow-xs overflow-hidden"
                      >
                        <div className="px-4 sm:px-5 py-3 bg-[#F5F2EA] border-b border-[#1A1A1A] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            <span className="px-2 py-0.5 font-bold bg-[#1A1A1A] text-[#FBF9F5]">
                              {alert.billId}
                            </span>
                            <span className="font-bold uppercase text-stone-700">
                              Scheduled: {alert.scheduledTime}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                                alert.importance === "Critical"
                                  ? "bg-rose-50 text-rose-900 border-rose-900/40"
                                  : alert.importance === "High"
                                  ? "bg-amber-50 text-amber-950 border-amber-900/40"
                                  : "bg-[#FBF9F5] text-stone-800 border-stone-400"
                              }`}
                            >
                              {alert.importance} Priority
                            </span>

                            <button
                              type="button"
                              aria-pressed={isNotified}
                              onClick={() => toggleNotification(alert.id)}
                              className={`text-[11px] px-2.5 py-1 font-mono font-bold uppercase border transition-colors inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                                isNotified
                                  ? "bg-emerald-900 text-[#FBF9F5] border-emerald-900"
                                  : "bg-[#FBF9F5] text-[#1A1A1A] border-[#1A1A1A] hover:bg-stone-200"
                              }`}
                            >
                              <Bell className="h-3 w-3" aria-hidden="true" />
                              <span>{isNotified ? "Armed" : "Notify"}</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-4 sm:p-5 space-y-4">
                          <div>
                            {onSelectBill ? (
                              <button
                                type="button"
                                onClick={() => onSelectBill(alert.billId)}
                                className="text-left font-headline font-black text-base text-[#1A1A1A] hover:underline leading-snug cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                {alert.billTitle}
                              </button>
                            ) : (
                              <h3 className="font-headline font-black text-base text-[#1A1A1A] leading-snug">
                                {alert.billTitle}
                              </h3>
                            )}
                            <p className="text-xs font-serif text-stone-800 leading-relaxed mt-2 p-3 bg-[#F5F2EA] border border-stone-400">
                              {alert.plainSummary}
                            </p>
                          </div>

                          <div className="p-4 bg-[#1A1A1A] text-[#FBF9F5] space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-stone-700 pb-2 gap-2">
                              <div className="flex items-center gap-2">
                                <User className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                                <span className="text-xs font-mono font-bold text-stone-200 uppercase">
                                  {selectedLeg?.name || "Selected Lawmaker"} Forecast
                                </span>
                              </div>
                              {predictionObj && (
                                <span className="text-[11px] font-mono font-bold text-amber-300 tabular-nums">
                                  {predictionObj.prediction} ({predictionObj.confidence}% Confidence)
                                </span>
                              )}
                            </div>

                            {predictionObj ? (
                              <p className="text-xs font-serif text-stone-200 leading-relaxed">
                                {predictionObj.reasoning}
                              </p>
                            ) : (
                              <p className="text-xs font-serif text-stone-300 leading-relaxed">
                                No forecast attached for this legislator on {alert.billId}. Choose another representative on the right panel.
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="p-4 bg-[#F5F2EA] border-t border-stone-300 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {onAskAi && (
                              <button
                                type="button"
                                onClick={() => onAskAi(aiCtx)}
                                className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ask AI</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(copyId, aiCtx.copyText)}
                              className="px-2.5 py-1.5 bg-[#FBF9F5] hover:bg-stone-200 text-[#1A1A1A] border border-[#1A1A1A] text-xs font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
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

                          {alert.billUrl && (
                            <a
                              href={alert.billUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-mono font-bold uppercase text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              <span>Congress.gov</span>
                              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Representative Focus Sidebar */}
              <aside className="lg:col-span-4 bg-[#FAF7F0] p-4 sm:p-5 border-2 border-[#1A1A1A] shadow-xs space-y-4">
                <div className="space-y-1 border-b border-stone-300 pb-3">
                  <h2 className="text-xs font-mono font-bold tracking-widest text-[#1A1A1A] uppercase flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-amber-800" aria-hidden="true" />
                    <span>Representative Focus</span>
                  </h2>
                  <p className="text-xs font-serif text-stone-700 leading-relaxed">
                    Select a lawmaker to cross-reference predicted vote alignments across scheduled dockets.
                  </p>
                </div>

                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {legislators.slice(0, 60).map((leg) => {
                    const isSelected = leg.id === selectedLegId;
                    return (
                      <button
                        key={leg.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedLegId(leg.id)}
                        className={`w-full text-left p-2.5 border flex items-center justify-between transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                          isSelected
                            ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A] font-bold"
                            : "bg-[#F5F2EA] hover:bg-stone-200 border-stone-400 text-[#1A1A1A]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs truncate">{leg.name}</div>
                          <div
                            className={`text-[10px] font-mono ${
                              isSelected ? "text-stone-300" : "text-stone-600"
                            } mt-0.5`}
                          >
                            {leg.party}-{leg.state} · {leg.chamber} · {leg.attendanceRate}% att.
                          </div>
                        </div>
                        {isSelected && <Check className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </aside>
            </div>
          )}

          {/* SUBVIEW B: UPCOMING DEBATES & HEARINGS */}
          {activeSubTab === "upcoming-debates" && (
            <div
              id="panel-upcoming-debates"
              role="tabpanel"
              aria-labelledby="tab-upcoming-debates"
              className="space-y-4"
            >
              <h2 className="text-xs font-mono font-bold text-stone-700 uppercase tracking-widest">
                Scheduled Congressional Debate &amp; Committee Hearings
              </h2>

              {sessions.length === 0 ? (
                <div className="p-10 text-center bg-[#FAF7F0] border-2 border-[#1A1A1A] text-stone-700 font-mono text-xs">
                  No active debates or hearings listed on the upcoming calendar.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {sessions.map((session, idx) => {
                    const isHigh = session.importance.toLowerCase() === "high";
                    const notifKey = `${session.chamber}-${session.date}-${idx}`;
                    const isArmed = Boolean(sessionNotifications[notifKey]);
                    const aiCtx = buildSessionAiContext(session);
                    const copyId = `rc-session-${idx}`;

                    return (
                      <article
                        key={idx}
                        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 shadow-xs"
                        id={`session-card-${idx}`}
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                          <div className="space-y-2.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                              <span className="px-2 py-0.5 font-bold bg-[#1A1A1A] text-[#FBF9F5] uppercase">
                                {session.chamber}
                              </span>
                              <span className="inline-flex items-center gap-1 text-stone-700 font-bold">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {session.date} · {session.time}
                              </span>
                              <span className="text-stone-700">· {session.status}</span>
                              {isHigh && (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-950 bg-amber-100 border border-amber-900/40 px-2 py-0.5 uppercase">
                                  <Layers className="h-3 w-3" aria-hidden="true" /> High Priority
                                </span>
                              )}
                            </div>

                            <h3 className="text-base font-headline font-black text-[#1A1A1A]">
                              {session.topic}
                            </h3>
                            <p className="text-xs font-serif text-stone-800 leading-relaxed">
                              {session.details}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0 border-t md:border-t-0 border-stone-300 pt-3 md:pt-0">
                            {onAskAi && (
                              <button
                                type="button"
                                onClick={() => onAskAi(aiCtx)}
                                className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ask AI</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(copyId, aiCtx.copyText)}
                              className="px-2.5 py-1.5 bg-[#FBF9F5] hover:bg-stone-200 text-[#1A1A1A] border border-[#1A1A1A] text-xs font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              {copiedKey === copyId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{copiedKey === copyId ? "Copied" : "Copy"}</span>
                            </button>
                            <button
                              type="button"
                              aria-pressed={isArmed}
                              onClick={() =>
                                setSessionNotifications((prev) => ({
                                  ...prev,
                                  [notifKey]: !prev[notifKey],
                                }))
                              }
                              className={`px-3 py-1.5 border text-xs font-mono font-bold uppercase inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                                isArmed
                                  ? "bg-emerald-900 border-emerald-900 text-[#FBF9F5]"
                                  : "bg-[#F5F2EA] border-stone-500 text-[#1A1A1A] hover:border-[#1A1A1A]"
                              }`}
                            >
                              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isArmed ? "Armed" : "Watch"}</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBVIEW C: COMPLETED ROLL CALL VOTES */}
          {activeSubTab === "completed-votes" && (
            <div
              id="panel-completed-votes"
              role="tabpanel"
              aria-labelledby="tab-completed-votes"
              className="space-y-4"
            >
              <h2 className="text-xs font-mono font-bold text-stone-700 uppercase tracking-widest">
                Completed Roll Call Votes &amp; Tallies
              </h2>

              {votes.length === 0 ? (
                <div className="p-10 text-center bg-[#FAF7F0] border-2 border-[#1A1A1A] text-stone-700 font-mono text-xs">
                  No completed roll-call votes logged recently.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {votes.map((vote, idx) => {
                    const totalVotes = vote.yeas + vote.nays;
                    const yeaPct = totalVotes > 0 ? Math.round((vote.yeas / totalVotes) * 100) : 0;
                    const nayPct = totalVotes > 0 ? Math.round((vote.nays / totalVotes) * 100) : 0;
                    const isPassed =
                      vote.result.toLowerCase().includes("passed") ||
                      vote.result.toLowerCase().includes("agreed");
                    const aiCtx = buildVoteAiContext(vote);
                    const copyId = `rc-vote-${vote.billId}-${idx}`;

                    return (
                      <article
                        key={`${vote.billId}-${idx}`}
                        id={`vote-card-${vote.billId.replace(/\s+/g, "-").toLowerCase()}`}
                        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] shadow-xs overflow-hidden flex flex-col justify-between"
                      >
                        <div className="px-4 py-3 bg-[#F5F2EA] border-b border-[#1A1A1A] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-mono">
                            <span className="px-2 py-0.5 font-bold bg-[#1A1A1A] text-[#FBF9F5]">
                              {vote.billId}
                            </span>
                            <span className="text-stone-700">Roll Call #{vote.rollCallNum}</span>
                          </div>
                          {isPassed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-emerald-950 bg-emerald-100 px-2 py-0.5 border border-emerald-900/40 uppercase">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Passed</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-rose-950 bg-rose-100 px-2 py-0.5 border border-rose-900/40 uppercase">
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Rejected</span>
                            </span>
                          )}
                        </div>

                        <div className="p-4 sm:p-5 space-y-4 flex-1">
                          <div>
                            {onSelectBill ? (
                              <button
                                type="button"
                                onClick={() => onSelectBill(vote.billId)}
                                className="text-left font-headline font-black text-base text-[#1A1A1A] hover:underline leading-snug cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                {vote.billTitle}
                              </button>
                            ) : (
                              <h3 className="font-headline font-black text-base text-[#1A1A1A] leading-snug">
                                {vote.billTitle}
                              </h3>
                            )}
                            <p className="text-[11px] text-stone-700 font-mono mt-1 uppercase">
                              {vote.votedChamber} · Voted {vote.date}
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-[11px] font-mono font-bold flex justify-between text-[#1A1A1A] tabular-nums">
                              <span>YEA: {vote.yeas} ({yeaPct}%)</span>
                              <span>NAY: {vote.nays} ({nayPct}%)</span>
                            </div>
                            <div
                              role="img"
                              aria-label={`Vote split: ${vote.yeas} Yea (${yeaPct}%), ${vote.nays} Nay (${nayPct}%)`}
                              className="h-2.5 w-full bg-stone-200 border border-[#1A1A1A] overflow-hidden flex"
                            >
                              <div className="bg-emerald-800 h-full" style={{ width: `${yeaPct}%` }} />
                              <div className="bg-rose-800 h-full" style={{ width: `${nayPct}%` }} />
                            </div>
                          </div>

                          {vote.partyBreakdown && (
                            <div className="p-3 bg-[#F5F2EA] border border-stone-400 flex items-start gap-2">
                              <Info className="h-4 w-4 text-stone-700 mt-0.5 shrink-0" aria-hidden="true" />
                              <div>
                                <h4 className="text-[10px] font-mono font-bold text-stone-700 uppercase tracking-wider">
                                  Party Alignment
                                </h4>
                                <p className="text-xs font-serif text-stone-900 leading-relaxed mt-0.5">
                                  {vote.partyBreakdown}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="p-4 bg-[#F5F2EA] border-t border-stone-300 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            {vote.isHighlyDisputed && (
                              <div className="text-[10px] text-amber-950 flex items-center gap-1.5 font-mono uppercase tracking-wider font-bold">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-800 shrink-0" aria-hidden="true" />
                                <span>Polarized Split</span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(copyId, aiCtx.copyText)}
                              className="px-2.5 py-1.5 bg-[#FBF9F5] hover:bg-stone-200 text-[#1A1A1A] border border-[#1A1A1A] text-xs font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              {copiedKey === copyId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{copiedKey === copyId ? "Copied" : "Copy"}</span>
                            </button>
                            {onAskAi && (
                              <button
                                type="button"
                                onClick={() => onAskAi(aiCtx)}
                                className="px-3 py-1.5 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ask AI</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
