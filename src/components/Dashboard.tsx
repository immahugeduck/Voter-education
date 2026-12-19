import React, { useState, useEffect, useCallback } from "react";
import {
  Landmark,
  FileText,
  Users,
  ChevronRight,
  MessageSquare,
  Copy,
  Check,
  MapPin,
} from "lucide-react";
import {
  Accomplishment,
  AiInquiryContext,
  DailyBrief,
  KeyIssue,
  LegislativeSession,
  LegislatorScorecard,
  RollCallVote,
  UpcomingVoteAlert,
} from "../types";
import {
  saveLastPulledLocalSnapshot,
  getLastPulledLocalSnapshot,
} from "../services/firebaseBackupService";
import DailyBriefHero from "./dashboard/DailyBriefHero";
import KeyIssuesPanel from "./dashboard/KeyIssuesPanel";
import AccomplishmentsAndSessionsPanel from "./dashboard/AccomplishmentsAndSessionsPanel";
import LibertyIndexDirectoryPanel from "./dashboard/LibertyIndexDirectoryPanel";
import LegislatorScorecardModal from "./LegislatorScorecardModal";
import { STATE_NAMES } from "./state-briefing/constants";
import { buildAccomplishmentAiContext } from "../utils/aiContextBuilders";

interface DashboardProps {
  accomplishments: Accomplishment[];
  onSelectBill: (id: string) => void;
  onRefresh: () => void;
  isLoading: boolean;
  watchlist: string[];
  toggleWatchlist: (id: string) => void;
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  selectedLocalState: string;
  onNavigateToTab?: (tab: string) => void;
  onStateChange?: (stateCode: string) => void;
  sessions?: LegislativeSession[];
  votes?: RollCallVote[];
  onAskAi?: (ctx: AiInquiryContext) => void;
}

type DashboardSubTab = "daily" | "activity" | "directory";

export default function Dashboard({
  accomplishments,
  onSelectBill,
  onRefresh,
  isLoading,
  watchlist,
  toggleWatchlist,
  followedLegislators = [],
  toggleFollowLegislator,
  selectedLocalState,
  onNavigateToTab,
  onStateChange,
  sessions: propSessions,
  votes: propVotes = [],
  onAskAi,
}: DashboardProps) {
  const [activeSubTab, setActiveSubTab] = useState<DashboardSubTab>("daily");

  // Daily Brief
  const [dailyBrief, setDailyBrief] = useState<DailyBrief | null>(() =>
    getLastPulledLocalSnapshot<DailyBrief>("dailyBrief")
  );
  const [briefSource, setBriefSource] = useState<string>("Cached Archive");
  const [loadingBrief, setLoadingBrief] = useState<boolean>(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  // Key Issues
  const [keyIssues, setKeyIssues] = useState<KeyIssue[]>(() =>
    getLastPulledLocalSnapshot<KeyIssue[]>("keyIssues") || []
  );
  const [loadingIssues, setLoadingIssues] = useState<boolean>(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [followedIssues, setFollowedIssues] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("capitol_followed_issues");
      return saved ? JSON.parse(saved) : ["issue-ai-safety", "issue-clean-energy"];
    } catch {
      return ["issue-ai-safety", "issue-clean-energy"];
    }
  });

  // Legislators, Sessions, and Vote Alerts
  const [legislators, setLegislators] = useState<LegislatorScorecard[]>(() =>
    getLastPulledLocalSnapshot<LegislatorScorecard[]>("legislators") || []
  );
  const [loadingLegs, setLoadingLegs] = useState<boolean>(false);
  const [legsError, setLegsError] = useState<string | null>(null);

  const [localSessions, setLocalSessions] = useState<LegislativeSession[]>([]);
  const [alerts, setAlerts] = useState<UpcomingVoteAlert[]>([]);
  const [selectedLegislator, setSelectedLegislator] = useState<LegislatorScorecard | null>(null);
  const [copiedBillId, setCopiedBillId] = useState<string | null>(null);

  const sessions = propSessions && propSessions.length > 0 ? propSessions : localSessions;

  const toggleFollowIssue = (issueId: string) => {
    setFollowedIssues((prev) => {
      const updated = prev.includes(issueId)
        ? prev.filter((id) => id !== issueId)
        : [...prev, issueId];
      try {
        localStorage.setItem("capitol_followed_issues", JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      return updated;
    });
  };

  const fetchDailyBrief = useCallback(async (forceRefresh = false) => {
    setLoadingBrief(true);
    setBriefError(null);
    try {
      const resp = await fetch(`/api/legislation/daily-brief${forceRefresh ? "?refresh=true" : ""}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading daily briefing`);
      const json = await resp.json();
      if (json?.data) {
        setDailyBrief(json.data);
        setBriefSource(
          json.source === "live"
            ? "Live Congressional Wire"
            : json.source === "cache"
            ? "Verified Daily Cache"
            : "Editorial Snapshot"
        );
        saveLastPulledLocalSnapshot("dailyBrief", json.data);
      } else {
        throw new Error("Briefing payload was empty.");
      }
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : "Could not reach press wire.");
    } finally {
      setLoadingBrief(false);
    }
  }, []);

  const fetchKeyIssues = useCallback(async (forceRefresh = false) => {
    setLoadingIssues(true);
    setIssuesError(null);
    try {
      const resp = await fetch(`/api/legislation/key-issues${forceRefresh ? "?refresh=true" : ""}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading key legislative issues`);
      const json = await resp.json();
      if (Array.isArray(json?.data)) {
        setKeyIssues(json.data);
        if (json.data.length > 0) saveLastPulledLocalSnapshot("keyIssues", json.data);
      } else {
        throw new Error("Key issues payload was malformed.");
      }
    } catch (err) {
      setIssuesError(err instanceof Error ? err.message : "Could not load key issues.");
    } finally {
      setLoadingIssues(false);
    }
  }, []);

  const fetchLegislators = useCallback(async () => {
    setLoadingLegs(true);
    setLegsError(null);
    try {
      const resp = await fetch("/api/legislation/legislators");
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading congressional directory`);
      const json = await resp.json();
      if (Array.isArray(json?.data)) {
        setLegislators(json.data);
        if (json.data.length > 0) saveLastPulledLocalSnapshot("legislators", json.data);
      } else {
        throw new Error("Directory response was malformed.");
      }
    } catch (err) {
      setLegsError(err instanceof Error ? err.message : "Could not load legislator roster.");
    } finally {
      setLoadingLegs(false);
    }
  }, []);

  const fetchAlertsAndSessions = useCallback(async () => {
    try {
      const [alertsResp, sessionsResp] = await Promise.all([
        fetch("/api/legislation/alerts"),
        propSessions && propSessions.length > 0
          ? Promise.resolve(null)
          : fetch("/api/legislation/sessions"),
      ]);
      if (alertsResp.ok) {
        const aJson = await alertsResp.json();
        if (Array.isArray(aJson?.data)) setAlerts(aJson.data);
      }
      if (sessionsResp && sessionsResp.ok) {
        const sJson = await sessionsResp.json();
        if (Array.isArray(sJson?.data)) setLocalSessions(sJson.data);
      }
    } catch {
      // Non-blocking supplementary feeds
    }
  }, [propSessions]);

  useEffect(() => {
    fetchDailyBrief(false);
    fetchKeyIssues(false);
    fetchLegislators();
    fetchAlertsAndSessions();
  }, [fetchDailyBrief, fetchKeyIssues, fetchLegislators, fetchAlertsAndSessions]);

  const handleCopyBill = (item: Accomplishment) => {
    const ctx = buildAccomplishmentAiContext(item);
    if (ctx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopiedBillId(item.id);
      setTimeout(() => setCopiedBillId((prev) => (prev === item.id ? null : prev)), 2000);
    }
  };

  const tabs: { id: DashboardSubTab; label: string; icon: React.ReactNode }[] = [
    {
      id: "daily",
      label: "Daily Briefing Front Page",
      icon: <FileText className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "activity",
      label: "Bills, Sessions & Committees",
      icon: <Landmark className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "directory",
      label: `Liberty Index Directory (${legislators.length})`,
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Masthead Editorial Banner */}
      <header className="bg-[#FAF7F0] p-5 sm:p-7 border-y-4 border-double border-[#1A1A1A] shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-stone-700">
              The Citizens Sentinel · 119th Congress Editorial Desk
            </p>
            <h1 className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] tracking-tight leading-tight">
              Congressional Broadsheet Intelligence
            </h1>
            <p className="font-serif text-stone-700 text-xs sm:text-sm leading-relaxed max-w-3xl">
              Non-partisan legislative reporting, plain-language bill briefs, live floor roll calls, and Liberty &amp; Prosperity scorecards.
            </p>
          </div>

          {/* Local State Quick Switcher */}
          <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
            <label
              htmlFor="dashboard-state-select"
              className="inline-flex items-center gap-1 text-[11px] font-mono font-bold uppercase text-stone-700"
            >
              <MapPin className="h-3.5 w-3.5 text-amber-800" aria-hidden="true" />
              <span>Your State:</span>
            </label>
            <select
              id="dashboard-state-select"
              value={selectedLocalState}
              onChange={(e) => onStateChange?.(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono font-bold bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-amber-600"
            >
              {Object.entries(STATE_NAMES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => onNavigateToTab("state-briefing")}
                className="px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[11px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                State Briefing →
              </button>
            )}
          </div>
        </div>

        {/* Static High-Contrast Chamber Summary Strip (no pulsing dots) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F5F2EA] p-3.5 border border-[#1A1A1A]">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#1A1A1A] text-[#FBF9F5] shrink-0">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-mono text-stone-700 font-bold uppercase tracking-wider">
                U.S. House of Representatives
              </p>
              <p className="text-xs font-serif font-bold text-[#1A1A1A] mt-0.5">
                119th Congress · Floor &amp; Committee Docket Active
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 border-t sm:border-t-0 sm:border-l border-stone-400 pt-3 sm:pt-0 sm:pl-4">
            <div className="p-2 bg-[#1A1A1A] text-[#FBF9F5] shrink-0">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-mono text-stone-700 font-bold uppercase tracking-wider">
                United States Senate
              </p>
              <p className="text-xs font-serif font-bold text-[#1A1A1A] mt-0.5">
                119th Congress · Executive Calendar &amp; Roll Calls
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Accessible Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex flex-col sm:flex-row border-b-2 border-[#1A1A1A] bg-[#FAF7F0] p-1 gap-1"
      >
        {tabs.map((tab) => {
          const isSelected = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`dashboard-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`dashboard-panel-${tab.id}`}
              onClick={() => setActiveSubTab(tab.id)}
              className={`flex-1 py-2.5 px-3 text-xs font-mono font-bold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                isSelected
                  ? "bg-[#1A1A1A] text-[#FBF9F5]"
                  : "text-stone-800 hover:bg-stone-200/80"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DAILY BRIEFING FRONT PAGE */}
      {activeSubTab === "daily" && (
        <div
          id="dashboard-panel-daily"
          role="tabpanel"
          aria-labelledby="dashboard-tab-daily"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          {/* Main Column (8 Cols): Congress Today Hero + Featured Legislation Wire */}
          <div className="lg:col-span-8 space-y-6">
            <DailyBriefHero
              dailyBrief={dailyBrief}
              loading={loadingBrief}
              error={briefError}
              sourceLabel={briefSource}
              onRetry={() => fetchDailyBrief(true)}
            />

            {/* Featured Legislative Bulletins */}
            <section
              aria-labelledby="featured-wire-heading"
              className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#1A1A1A] pb-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
                    Capitol Legislative Wire
                  </p>
                  <h2 id="featured-wire-heading" className="text-lg font-headline font-black text-[#1A1A1A]">
                    Featured Bills &amp; Floor Actions
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("activity")}
                  className="text-xs font-mono font-bold uppercase text-amber-900 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  View All Activity →
                </button>
              </div>

              {accomplishments.length === 0 ? (
                <p className="text-xs font-mono text-stone-600 py-6 text-center">
                  {isLoading ? "Loading Capitol legislative wire..." : "No featured bills loaded yet."}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {accomplishments.slice(0, 4).map((item) => {
                    const aiCtx = buildAccomplishmentAiContext(item);
                    return (
                      <article
                        key={item.id}
                        className="p-3.5 bg-[#F5F2EA] border border-[#1A1A1A] flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="font-bold text-[#1A1A1A] bg-stone-300/80 px-1.5 py-0.5">
                              {item.id}
                            </span>
                            <span className="font-bold uppercase text-emerald-900">
                              {item.outcome || "Active"}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectBill(item.id)}
                            className="text-left text-sm font-headline font-bold text-[#1A1A1A] hover:underline leading-snug cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            {item.title}
                          </button>
                          <p className="text-xs font-serif text-stone-700 line-clamp-2 leading-relaxed">
                            {item.synopsis}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-stone-300 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                          <button
                            type="button"
                            onClick={() => onSelectBill(item.id)}
                            className="font-bold uppercase text-[#1A1A1A] hover:underline inline-flex items-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            <span>Brief</span>
                            <ChevronRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                          {onAskAi && (
                            <button
                              type="button"
                              onClick={() => onAskAi(aiCtx)}
                              className="font-bold uppercase text-amber-900 hover:underline inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              <MessageSquare className="h-3 w-3" aria-hidden="true" />
                              <span>Ask AI</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyBill(item)}
                            className="ml-auto text-stone-700 hover:text-[#1A1A1A] inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            aria-label={`Copy ${item.id} brief`}
                          >
                            {copiedBillId === item.id ? (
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
              )}
            </section>
          </div>

          {/* Right Rail (4 Cols): Key Issues & Pro/Con Viewpoints */}
          <div className="lg:col-span-4 space-y-6">
            <KeyIssuesPanel
              keyIssues={keyIssues}
              loading={loadingIssues}
              error={issuesError}
              followedIssues={followedIssues}
              onToggleFollowIssue={toggleFollowIssue}
              onRetry={() => fetchKeyIssues(true)}
            />
          </div>
        </div>
      )}

      {/* TAB 2: ACCOMPLISHMENTS, FLOOR SESSIONS, ALERTS & COMMITTEES */}
      {activeSubTab === "activity" && (
        <div
          id="dashboard-panel-activity"
          role="tabpanel"
          aria-labelledby="dashboard-tab-activity"
        >
          <AccomplishmentsAndSessionsPanel
            accomplishments={accomplishments}
            sessions={sessions}
            alerts={alerts}
            legislators={legislators}
            watchlist={watchlist}
            toggleWatchlist={toggleWatchlist}
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            onSelectBill={onSelectBill}
            onInspectLegislator={(leg) => setSelectedLegislator(leg)}
            onAskAi={onAskAi}
            loading={isLoading}
            onRefresh={() => {
              onRefresh();
              fetchAlertsAndSessions();
            }}
          />
        </div>
      )}

      {/* TAB 3: LIBERTY & PROSPERITY INDEX DIRECTORY */}
      {activeSubTab === "directory" && (
        <div
          id="dashboard-panel-directory"
          role="tabpanel"
          aria-labelledby="dashboard-tab-directory"
        >
          <LibertyIndexDirectoryPanel
            legislators={legislators}
            loading={loadingLegs}
            error={legsError}
            onRetry={fetchLegislators}
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            onInspectLegislator={(leg) => setSelectedLegislator(leg)}
            onSelectBill={onSelectBill}
            onAskAi={onAskAi}
          />
        </div>
      )}

      {/* Legislator Scorecard Modal */}
      {selectedLegislator && (
        <LegislatorScorecardModal
          legislator={selectedLegislator}
          isFollowed={followedLegislators.includes(selectedLegislator.id)}
          onToggleFollow={toggleFollowLegislator}
          onClose={() => setSelectedLegislator(null)}
          onSelectBill={onSelectBill}
          onAskAi={onAskAi}
          liveVotes={propVotes}
          upcomingAlerts={alerts}
        />
      )}
    </div>
  );
}
