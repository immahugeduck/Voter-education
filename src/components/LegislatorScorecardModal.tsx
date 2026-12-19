import React, { useEffect, useState } from "react";
import {
  X,
  Star,
  ExternalLink,
  Landmark,
  FileText,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Copy,
  Check,
  MessageSquare,
  Bell,
} from "lucide-react";
import {
  AiInquiryContext,
  LegislatorScorecard,
  RollCallVote,
  UpcomingVoteAlert,
} from "../types";
import {
  STATE_NAMES,
  getInitials,
  getPartyBadgeClasses,
  getPartyFullName,
  normalizeBillKey,
} from "./state-briefing/constants";
import { buildLegislatorAiContext } from "../utils/aiContextBuilders";

interface LegislatorScorecardModalProps {
  legislator: LegislatorScorecard;
  isFollowed: boolean;
  onToggleFollow: (id: string) => void;
  onClose: () => void;
  onSelectBill?: (billId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
  liveVotes?: RollCallVote[];
  upcomingAlerts?: UpcomingVoteAlert[];
}

export default function LegislatorScorecardModal({
  legislator,
  isFollowed,
  onToggleFollow,
  onClose,
  onSelectBill,
  onAskAi,
  liveVotes = [],
  upcomingAlerts = [],
}: LegislatorScorecardModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const votesByBillKey = new Map<string, RollCallVote>();
  for (const v of liveVotes) {
    const k = normalizeBillKey(v.billId);
    if (k && !votesByBillKey.has(k)) votesByBillKey.set(k, v);
  }

  const lastName = legislator.name.toLowerCase().split(" ").slice(-1)[0] || "";
  const matchedPredictions = upcomingAlerts
    .map((alert) => {
      const pred = alert.predictedVotes?.find(
        (p) =>
          p.legislatorId === legislator.id ||
          (lastName.length > 2 && p.legislatorName.toLowerCase().includes(lastName))
      );
      return pred ? { alert, prediction: pred } : null;
    })
    .filter(Boolean) as {
    alert: UpcomingVoteAlert;
    prediction: UpcomingVoteAlert["predictedVotes"][number];
  }[];

  const aiCtx = buildLegislatorAiContext(legislator);
  const bioguideUrl = `https://bioguide.congress.gov/search/bio/${encodeURIComponent(legislator.id)}`;

  const handleCopy = () => {
    if (aiCtx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(aiCtx.copyText).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const renderVoteIcon = (vote: string) => {
    const normalized = vote.toLowerCase();
    if (normalized === "yea") {
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-900 shrink-0" aria-hidden="true" />;
    }
    if (normalized === "nay") {
      return <XCircle className="h-3.5 w-3.5 text-rose-900 shrink-0" aria-hidden="true" />;
    }
    return <MinusCircle className="h-3.5 w-3.5 text-stone-600 shrink-0" aria-hidden="true" />;
  };

  return (
    <div
      className="fixed inset-0 bg-stone-900/80 backdrop-blur-xs flex items-center justify-end z-50 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legislator-scorecard-modal-title"
        className="w-full max-w-3xl bg-[#FAF7F0] border-l-0 sm:border-l-4 border-double border-[#1A1A1A] h-full flex flex-col shadow-2xl"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#F5F2EA] border-b-2 border-[#1A1A1A] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`px-2 py-0.5 text-[11px] font-mono font-bold uppercase border shrink-0 ${getPartyBadgeClasses(
                legislator.party
              )}`}
            >
              {getPartyFullName(legislator.party)}
            </span>
            <span className="text-xs font-mono text-stone-700 truncate">
              {legislator.chamber} · {STATE_NAMES[legislator.state] || legislator.state}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Copy Profile</span>
                </>
              )}
            </button>
            {onAskAi && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAskAi(aiCtx);
                }}
                className="px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ask AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close legislator scorecard dialog"
              className="p-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Identity Masthead */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-[#1A1A1A] pb-4">
            <div className="flex items-start gap-3.5">
              {legislator.imageUrl ? (
                <img
                  src={legislator.imageUrl}
                  alt={`Portrait of ${legislator.name}`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="w-16 h-20 object-cover border-2 border-[#1A1A1A] bg-stone-200 shrink-0"
                />
              ) : (
                <div className="w-16 h-20 border-2 border-[#1A1A1A] bg-stone-200 flex items-center justify-center font-mono font-bold text-stone-800 shrink-0">
                  {getInitials(legislator.name)}
                </div>
              )}
              <div className="min-w-0">
                <h2
                  id="legislator-scorecard-modal-title"
                  className="text-xl sm:text-2xl font-headline font-black text-[#1A1A1A] leading-tight"
                >
                  {legislator.name}
                </h2>
                <p className="text-xs font-mono text-stone-700 mt-1">
                  {legislator.chamber} · {STATE_NAMES[legislator.state] || legislator.state} ({legislator.state}) · Bioguide {legislator.id}
                </p>
                {legislator.libertyProsperityIndex && (
                  <p className="text-xs font-mono font-bold text-amber-950 mt-2">
                    Liberty &amp; Prosperity Index: Grade {legislator.libertyProsperityIndex.grade} ·{" "}
                    <span className="tabular-nums">{legislator.libertyProsperityIndex.overallScore}/100</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFollow(legislator.id)}
                aria-pressed={isFollowed}
                className={`px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider border transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                  isFollowed
                    ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                    : "bg-[#FBF9F5] text-[#1A1A1A] border-[#1A1A1A] hover:bg-stone-200"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${isFollowed ? "fill-amber-400 text-amber-400" : ""}`}
                  aria-hidden="true"
                />
                <span>{isFollowed ? "In Squad" : "Draft to Squad"}</span>
              </button>
              <a
                href={bioguideUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider border border-stone-600 bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 transition-colors inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <span>Bioguide</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Core Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#F5F2EA] border border-[#1A1A1A] p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">Floor Attendance</p>
              <p className="mt-1 text-2xl font-mono font-black text-[#1A1A1A] tabular-nums">
                {legislator.attendanceRate}%
              </p>
            </div>
            <div className="bg-[#F5F2EA] border border-[#1A1A1A] p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">Bills Sponsored</p>
              <p className="mt-1 text-2xl font-mono font-black text-[#1A1A1A] tabular-nums">
                {legislator.billsSponsored}
              </p>
            </div>
            <div className="bg-[#F5F2EA] border border-[#1A1A1A] p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">Cosponsored</p>
              <p className="mt-1 text-2xl font-mono font-black text-[#1A1A1A] tabular-nums">
                {legislator.billsCosponsored}
              </p>
            </div>
            <div className="bg-[#F5F2EA] border border-[#1A1A1A] p-3">
              <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">Index Score</p>
              <p className="mt-1 text-2xl font-mono font-black text-[#1A1A1A] tabular-nums">
                {legislator.libertyProsperityIndex?.overallScore ?? "—"}
              </p>
            </div>
          </div>

          {/* Liberty & Prosperity Pillars */}
          {legislator.libertyProsperityIndex && (
            <section className="bg-[#F5F2EA] border border-[#1A1A1A] p-4 space-y-3" aria-labelledby="lpi-heading">
              <div className="flex items-center justify-between gap-2 border-b border-stone-300 pb-2">
                <h3 id="lpi-heading" className="text-xs font-mono font-bold uppercase tracking-wider text-[#1A1A1A]">
                  Liberty &amp; Prosperity Index Breakdown
                </h3>
                <span className="text-xs font-mono font-bold text-[#1A1A1A] tabular-nums">
                  Grade {legislator.libertyProsperityIndex.grade} ({legislator.libertyProsperityIndex.overallScore}/100)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div className="bg-[#FAF7F0] border border-stone-400 p-2.5">
                  <div className="text-stone-600 text-[10px] uppercase">Constituent Benefit</div>
                  <div className="text-lg font-bold text-[#1A1A1A] tabular-nums mt-0.5">
                    {legislator.libertyProsperityIndex.constituentBenefit}/100
                  </div>
                </div>
                <div className="bg-[#FAF7F0] border border-stone-400 p-2.5">
                  <div className="text-stone-600 text-[10px] uppercase">Freedom Safeguard</div>
                  <div className="text-lg font-bold text-[#1A1A1A] tabular-nums mt-0.5">
                    {legislator.libertyProsperityIndex.freedomSafeguard}/100
                  </div>
                </div>
                <div className="bg-[#FAF7F0] border border-stone-400 p-2.5">
                  <div className="text-stone-600 text-[10px] uppercase">Pursuit of Happiness</div>
                  <div className="text-lg font-bold text-[#1A1A1A] tabular-nums mt-0.5">
                    {legislator.libertyProsperityIndex.happinessPursuit}/100
                  </div>
                </div>
              </div>
              {legislator.libertyProsperityIndex.summary && (
                <p className="text-xs font-serif text-stone-800 leading-relaxed">
                  {legislator.libertyProsperityIndex.summary}
                </p>
              )}
            </section>
          )}

          {/* Standing Committees */}
          {Array.isArray(legislator.committees) && legislator.committees.length > 0 && (
            <section className="space-y-2" aria-labelledby="committees-heading">
              <h3
                id="committees-heading"
                className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5"
              >
                <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Standing Committee Assignments</span>
              </h3>
              <p className="text-xs font-serif text-stone-800 bg-[#F5F2EA] border border-stone-400 p-3">
                {legislator.committees.join(" · ")}
              </p>
            </section>
          )}

          {/* Upcoming Vote Predictions */}
          {matchedPredictions.length > 0 && (
            <section className="space-y-2.5" aria-labelledby="predictions-heading">
              <h3
                id="predictions-heading"
                className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upcoming Floor Vote Forecasts ({matchedPredictions.length})</span>
              </h3>
              <div className="divide-y divide-stone-300 border border-[#1A1A1A] bg-[#F5F2EA]">
                {matchedPredictions.map(({ alert, prediction }) => (
                  <div key={alert.id} className="p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className="font-bold text-[#1A1A1A]">
                        {alert.billId} · {alert.scheduledTime}
                      </span>
                      <span
                        className={`font-bold uppercase ${
                          prediction.prediction.toLowerCase().includes("yea")
                            ? "text-emerald-900"
                            : prediction.prediction.toLowerCase().includes("nay")
                            ? "text-rose-900"
                            : "text-stone-700"
                        }`}
                      >
                        Forecast: {prediction.prediction} ({prediction.confidence}%)
                      </span>
                    </div>
                    <p className="text-xs font-headline font-bold text-[#1A1A1A]">{alert.billTitle}</p>
                    <p className="text-xs font-serif text-stone-700 leading-relaxed">{prediction.reasoning}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recorded Floor Voting History */}
          <section className="space-y-2.5" aria-labelledby="voting-record-heading">
            <h3
              id="voting-record-heading"
              className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recorded Legislative Votes</span>
            </h3>
            {Array.isArray(legislator.votingHistory) && legislator.votingHistory.length > 0 ? (
              <div className="divide-y divide-stone-300 border border-[#1A1A1A] bg-[#F5F2EA]">
                {legislator.votingHistory.map((v, idx) => {
                  const liveRc = votesByBillKey.get(normalizeBillKey(v.billId));
                  return (
                    <div
                      key={`${v.billId}-${idx}`}
                      className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-700">
                          <span className="font-bold text-[#1A1A1A]">{v.billId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{v.date}</span>
                          {liveRc && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                Floor: {liveRc.result} ({liveRc.yeas}–{liveRc.nays})
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs font-headline font-bold text-[#1A1A1A] mt-1">{v.billTitle}</p>
                        {v.impact && <p className="text-xs font-serif text-stone-700 mt-0.5">{v.impact}</p>}
                        {onSelectBill && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectBill(v.billId);
                            }}
                            className="mt-1.5 text-[11px] font-mono font-bold uppercase text-amber-900 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          >
                            Inspect Bill Brief →
                          </button>
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-stone-500 bg-[#FBF9F5] font-mono text-xs font-bold uppercase text-[#1A1A1A] self-start shrink-0">
                        {renderVoteIcon(v.vote)}
                        <span>{v.vote}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs font-mono text-stone-600 bg-[#F5F2EA] border border-stone-300 p-4">
                No individual roll-call entries are attached to this legislator record yet.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
