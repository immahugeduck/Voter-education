import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  Shield,
  X,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  Cloud,
  HardDrive,
  Bell,
  FileText,
  MessageSquare,
  CheckCircle2,
  XCircle,
  MinusCircle,
} from "lucide-react";
import {
  AiInquiryContext,
  LegislatorScorecard,
  RollCallVote,
  UpcomingVoteAlert,
} from "../types";
import { useAuth } from "../AuthContext";
import LegislatorScorecardModal from "./LegislatorScorecardModal";
import {
  STATE_NAMES,
  getInitials,
  getPartyBadgeClasses,
  getPartyFullName,
  normalizeBillKey,
} from "./state-briefing/constants";
import { buildLegislatorAiContext } from "../utils/aiContextBuilders";

interface MySquadDashboardProps {
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  onSelectBill?: (billId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
  onNavigateToTab?: (tab: string) => void;
}

export default function MySquadDashboard({
  followedLegislators,
  toggleFollowLegislator,
  onSelectBill,
  onAskAi,
  onNavigateToTab,
}: MySquadDashboardProps) {
  const { user, signInWithGoogle } = useAuth();
  const [allLegislators, setAllLegislators] = useState<LegislatorScorecard[]>([]);
  const [liveVotes, setLiveVotes] = useState<RollCallVote[]>([]);
  const [alerts, setAlerts] = useState<UpcomingVoteAlert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSquad, setCopiedSquad] = useState(false);
  const [copiedLegId, setCopiedLegId] = useState<string | null>(null);
  const [selectedLegislator, setSelectedLegislator] = useState<LegislatorScorecard | null>(null);

  const loadSquadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [legsRes, votesRes, alertsRes] = await Promise.all([
        fetch("/api/legislation/legislators"),
        fetch("/api/legislation/votes"),
        fetch("/api/legislation/alerts"),
      ]);

      if (!legsRes.ok) {
        throw new Error(`Unable to load 119th Congress roster (HTTP ${legsRes.status}).`);
      }

      const legsJson = await legsRes.json();
      setAllLegislators(Array.isArray(legsJson?.data) ? legsJson.data : []);

      if (votesRes.ok) {
        const votesJson = await votesRes.json();
        setLiveVotes(Array.isArray(votesJson?.data) ? votesJson.data : []);
      }

      if (alertsRes.ok) {
        const alertsJson = await alertsRes.json();
        setAlerts(Array.isArray(alertsJson?.data) ? alertsJson.data : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load My Squad intelligence.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSquadData();
  }, [loadSquadData]);

  const squad = useMemo(
    () => allLegislators.filter((l) => followedLegislators.includes(l.id)),
    [allLegislators, followedLegislators]
  );

  const votesByBillKey = useMemo(() => {
    const map = new Map<string, RollCallVote>();
    for (const v of liveVotes) {
      const key = normalizeBillKey(v.billId);
      if (key && !map.has(key)) map.set(key, v);
    }
    return map;
  }, [liveVotes]);

  const getPredictionsForMember = (member: LegislatorScorecard) => {
    const lastName = member.name.toLowerCase().split(" ").slice(-1)[0] || "";
    return alerts
      .map((alert) => {
        const pred = alert.predictedVotes?.find(
          (p) =>
            p.legislatorId === member.id ||
            (lastName.length > 2 && p.legislatorName.toLowerCase().includes(lastName))
        );
        return pred ? { alert, prediction: pred } : null;
      })
      .filter(Boolean) as {
      alert: UpcomingVoteAlert;
      prediction: UpcomingVoteAlert["predictedVotes"][number];
    }[];
  };

  const avgAttendance =
    squad.length > 0
      ? Math.round(squad.reduce((acc, curr) => acc + curr.attendanceRate, 0) / squad.length)
      : 0;

  const avgIndex =
    squad.length > 0
      ? Math.round(
          squad.reduce(
            (acc, curr) => acc + (curr.libertyProsperityIndex?.overallScore ?? 50),
            0
          ) / squad.length
        )
      : 0;

  const totalUpcomingAlertsForSquad = useMemo(
    () => squad.reduce((sum, member) => sum + getPredictionsForMember(member).length, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [squad, alerts]
  );

  const handleCopySquadMarkdown = () => {
    if (squad.length === 0 || !navigator.clipboard) return;
    const lines: string[] = [
      "# My Congressional Squad — The Citizens Sentinel",
      "",
      `- Drafted Lawmakers: ${squad.length}`,
      `- Average Floor Attendance: ${avgAttendance}%`,
      `- Average Liberty & Prosperity Index: ${avgIndex}/100`,
      "",
      "## Drafted Roster",
    ];

    for (const leg of squad) {
      lines.push(`### ${leg.name} (${leg.party}-${leg.state}, ${leg.chamber})`);
      lines.push(`- Floor Attendance: ${leg.attendanceRate}%`);
      lines.push(
        `- Liberty & Prosperity Index: ${leg.libertyProsperityIndex?.grade ?? "N/A"} (${
          leg.libertyProsperityIndex?.overallScore ?? "N/A"
        }/100)`
      );
      lines.push(`- Bills Sponsored: ${leg.billsSponsored}`);
      lines.push("");
    }

    navigator.clipboard.writeText(lines.join("\n")).catch(() => {});
    setCopiedSquad(true);
    setTimeout(() => setCopiedSquad(false), 2000);
  };

  const handleCopyMember = (member: LegislatorScorecard) => {
    const ctx = buildLegislatorAiContext(member);
    if (ctx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopiedLegId(member.id);
      setTimeout(() => setCopiedLegId((prev) => (prev === member.id ? null : prev)), 2000);
    }
  };

  const renderVoteIcon = (vote: string) => {
    const lower = vote.toLowerCase();
    if (lower === "yea") return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-900 shrink-0" aria-hidden="true" />;
    if (lower === "nay") return <XCircle className="h-3.5 w-3.5 text-rose-900 shrink-0" aria-hidden="true" />;
    return <MinusCircle className="h-3.5 w-3.5 text-stone-600 shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Broadsheet Header */}
      <header className="bg-[#FAF7F0] border-y-4 border-double border-[#1A1A1A] p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-stone-700">
              Personal Accountability Desk · 119th Congress
            </p>
            <h1 className="font-headline font-black text-2xl sm:text-3xl tracking-tight text-[#1A1A1A] flex items-center gap-2.5">
              <Users className="h-7 w-7 text-amber-800 shrink-0" aria-hidden="true" />
              <span>My Congressional Squad</span>
            </h1>
            <p className="text-xs sm:text-sm font-serif text-stone-700 max-w-2xl leading-relaxed">
              Track your drafted lawmakers against live congressional floor roll calls, upcoming vote forecasts, and Liberty &amp; Prosperity scorecards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadSquadData}
              disabled={loading}
              className="px-3 py-2 border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 disabled:opacity-50 text-[#1A1A1A] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Sync Votes</span>
            </button>
            {squad.length > 0 && (
              <button
                type="button"
                onClick={handleCopySquadMarkdown}
                className="px-3 py-2 bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                {copiedSquad ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Copied Roster</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Squad Brief</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Sync Status Bar */}
        <div className="bg-[#F5F2EA] border border-[#1A1A1A] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
          {user ? (
            <div className="flex items-center gap-2 text-emerald-950">
              <Cloud className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
              <span>
                Cloud Sync Active ({user.email}) — Your drafted lawmakers sync automatically across devices.
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-stone-800">
                <HardDrive className="h-4 w-4 text-stone-700 shrink-0" aria-hidden="true" />
                <span>Saved locally on this browser. Sign in to sync your Squad to Firestore across devices.</span>
              </div>
              <button
                type="button"
                onClick={() => signInWithGoogle()}
                className="px-3 py-1 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[11px] font-mono font-bold uppercase tracking-wider cursor-pointer self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Sign In to Sync
              </button>
            </>
          )}
        </div>
      </header>

      {/* Loading State */}
      {loading && allLegislators.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FAF7F0] border-2 border-[#1A1A1A] py-20 text-center space-y-3"
        >
          <RefreshCw className="h-7 w-7 text-[#1A1A1A] animate-spin mx-auto" aria-hidden="true" />
          <p className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700">
            Cross-referencing squad with live floor roll calls &amp; alerts...
          </p>
        </div>
      ) : error && allLegislators.length === 0 ? (
        <div
          role="alert"
          className="p-5 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-headline font-bold">Could Not Load Squad Data</h2>
              <p className="text-xs font-serif mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadSquadData}
            className="px-4 py-2 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Retry
          </button>
        </div>
      ) : squad.length === 0 ? (
        <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-8 sm:p-12 text-center space-y-4">
          <Shield className="h-12 w-12 text-stone-600 mx-auto" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2 className="text-xl font-headline font-black text-[#1A1A1A]">No Lawmakers Drafted Yet</h2>
            <p className="text-sm font-serif text-stone-700 max-w-lg mx-auto leading-relaxed">
              Draft your U.S. Senators and Representatives from the State Briefing or the Liberty Index Directory to monitor their live floor roll-call votes and upcoming vote forecasts here.
            </p>
          </div>
          {onNavigateToTab && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateToTab("state-briefing")}
                className="px-4 py-2 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Open State Briefing
              </button>
              <button
                type="button"
                onClick={() => onNavigateToTab("dashboard")}
                className="px-4 py-2 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Browse Congress Directory
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Aggregated Squad Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4">
              <span className="text-[10px] font-mono font-bold text-stone-600 uppercase tracking-wider block">
                Drafted Members
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-[#1A1A1A] tabular-nums mt-1 block">
                {squad.length}
              </span>
            </div>
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4">
              <span className="text-[10px] font-mono font-bold text-stone-600 uppercase tracking-wider block">
                Avg Floor Attendance
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-[#1A1A1A] tabular-nums mt-1 block">
                {avgAttendance}%
              </span>
            </div>
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4">
              <span className="text-[10px] font-mono font-bold text-stone-600 uppercase tracking-wider block">
                Avg Liberty Index
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-[#1A1A1A] tabular-nums mt-1 block">
                {avgIndex}/100
              </span>
            </div>
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4">
              <span className="text-[10px] font-mono font-bold text-stone-600 uppercase tracking-wider block">
                Active Vote Forecasts
              </span>
              <span className="text-2xl sm:text-3xl font-mono font-black text-[#1A1A1A] tabular-nums mt-1 block">
                {totalUpcomingAlertsForSquad}
              </span>
            </div>
          </div>

          {/* Squad Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {squad.map((member) => {
              const memberPredictions = getPredictionsForMember(member);
              const lpi = member.libertyProsperityIndex;
              return (
                <article
                  key={member.id}
                  className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                    {/* Member Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-stone-300 pb-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {member.imageUrl ? (
                          <img
                            src={member.imageUrl}
                            alt={`Portrait of ${member.name}`}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="w-12 h-14 object-cover border border-[#1A1A1A] bg-stone-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-14 border border-[#1A1A1A] bg-stone-200 flex items-center justify-center font-mono text-xs font-bold text-stone-800 shrink-0">
                            {getInitials(member.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedLegislator(member)}
                            className="text-left text-lg font-headline font-black text-[#1A1A1A] hover:underline leading-tight cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            {member.name}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase border ${getPartyBadgeClasses(
                                member.party
                              )}`}
                            >
                              {getPartyFullName(member.party)}
                            </span>
                            <span className="text-xs font-mono text-stone-700">
                              {member.chamber} · {STATE_NAMES[member.state] || member.state}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleFollowLegislator(member.id)}
                        aria-label={`Remove ${member.name} from My Squad`}
                        className="p-1.5 border border-stone-400 bg-[#FBF9F5] text-stone-700 hover:bg-rose-50 hover:text-rose-900 hover:border-rose-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Metrics Row */}
                    <div className="grid grid-cols-3 gap-2 bg-[#F5F2EA] border border-stone-400 p-2.5 text-center">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-stone-600 block">Attendance</span>
                        <span className="text-sm font-mono font-black text-[#1A1A1A] tabular-nums">
                          {member.attendanceRate}%
                        </span>
                      </div>
                      <div className="border-x border-stone-300">
                        <span className="text-[10px] font-mono uppercase text-stone-600 block">Index Grade</span>
                        <span className="text-sm font-mono font-black text-[#1A1A1A] tabular-nums">
                          {lpi ? `${lpi.grade} (${lpi.overallScore})` : "N/A"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase text-stone-600 block">Sponsored</span>
                        <span className="text-sm font-mono font-black text-[#1A1A1A] tabular-nums">
                          {member.billsSponsored}
                        </span>
                      </div>
                    </div>

                    {/* Cross-Referenced Recent Recorded Floor Votes */}
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Recent Recorded Floor Votes</span>
                      </h3>
                      {Array.isArray(member.votingHistory) && member.votingHistory.length > 0 ? (
                        <ul className="space-y-1.5">
                          {member.votingHistory.slice(0, 3).map((v, idx) => {
                            const matchedRc = votesByBillKey.get(normalizeBillKey(v.billId));
                            return (
                              <li
                                key={`${v.billId}-${idx}`}
                                className="p-2.5 bg-[#F5F2EA] border border-stone-400 flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                                    {onSelectBill ? (
                                      <button
                                        type="button"
                                        onClick={() => onSelectBill(v.billId)}
                                        className="font-bold text-[#1A1A1A] hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                                      >
                                        {v.billId}
                                      </button>
                                    ) : (
                                      <span className="font-bold text-[#1A1A1A]">{v.billId}</span>
                                    )}
                                    <span className="text-stone-600">· {v.date}</span>
                                    {matchedRc && (
                                      <span className="text-stone-700 font-semibold tabular-nums">
                                        · Floor {matchedRc.result} ({matchedRc.yeas}–{matchedRc.nays})
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-serif text-stone-800 line-clamp-1 mt-0.5">{v.billTitle}</p>
                                </div>
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase text-[#1A1A1A] shrink-0">
                                  {renderVoteIcon(v.vote)}
                                  <span>{v.vote}</span>
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-xs font-mono text-stone-600 bg-[#F5F2EA] border border-stone-300 p-2.5">
                          No individual roll-call entries attached yet.
                        </p>
                      )}
                    </div>

                    {/* Cross-Referenced Upcoming Vote Predictions */}
                    {memberPredictions.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Upcoming Floor Vote Forecasts</span>
                        </h3>
                        <ul className="space-y-1.5">
                          {memberPredictions.slice(0, 2).map(({ alert, prediction }) => (
                            <li
                              key={alert.id}
                              className="p-2.5 bg-amber-50/70 border border-amber-900/50 text-xs space-y-0.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                                <span className="font-bold text-[#1A1A1A]">
                                  {alert.billId} · {alert.scheduledTime}
                                </span>
                                <span className="font-bold uppercase text-amber-950 tabular-nums">
                                  {prediction.prediction} ({prediction.confidence}%)
                                </span>
                              </div>
                              <p className="font-serif text-stone-800 line-clamp-1">{alert.billTitle}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Member Footer Actions */}
                  <div className="pt-3 border-t border-stone-300 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedLegislator(member)}
                      className="flex-1 px-3 py-2 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      Full Scorecard
                    </button>
                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() => onAskAi(buildLegislatorAiContext(member))}
                        className="px-3 py-2 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ask AI</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyMember(member)}
                      aria-label={`Copy profile for ${member.name}`}
                      className="px-2.5 py-2 bg-[#FBF9F5] text-stone-800 border border-stone-400 hover:border-[#1A1A1A] text-xs font-mono font-bold inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      {copiedLegId === member.id ? (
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
        </>
      )}

      {/* Full Legislator Scorecard Modal */}
      {selectedLegislator && (
        <LegislatorScorecardModal
          legislator={selectedLegislator}
          isFollowed={followedLegislators.includes(selectedLegislator.id)}
          onToggleFollow={toggleFollowLegislator}
          onClose={() => setSelectedLegislator(null)}
          onSelectBill={onSelectBill}
          onAskAi={onAskAi}
          liveVotes={liveVotes}
          upcomingAlerts={alerts}
        />
      )}
    </div>
  );
}
