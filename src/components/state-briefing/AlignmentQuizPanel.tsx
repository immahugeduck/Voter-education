import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  SkipForward,
  RotateCcw,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Scale,
  AlertCircle,
  MessageSquare,
  Copy,
  Check,
  FileText,
} from 'lucide-react';
import { Accomplishment, AiInquiryContext, RollCallVote } from '../../types';
import { buildBillAiContext } from '../../utils/aiContextBuilders';
import {
  LegislatorWithDistrict,
  STATE_NAMES,
  computeStateDelegationSummary,
  getPartyBadgeClasses,
  normalizeBillKey,
  normalizePartyCode,
} from './constants';

interface AlignmentQuizPanelProps {
  legislators: LegislatorWithDistrict[];
  rollCallVotes: RollCallVote[];
  accomplishments: Accomplishment[];
  selectedState: string;
  onSelectState: (stateCode: string) => void;
  onInspectStateDelegation: (stateCode: string) => void;
  onSelectBill?: (billId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

interface LiveMeasurePrompt {
  key: string;
  billId: string;
  title: string;
  chamber: string;
  date: string;
  description: string;
  floorOutcome: 'Yea' | 'Nay' | null;
  tallyLabel: string;
}

type UserStance = 'Yea' | 'Nay' | 'Skip';

export const AlignmentQuizPanel: React.FC<AlignmentQuizPanelProps> = ({
  legislators,
  rollCallVotes,
  accomplishments,
  selectedState,
  onSelectState,
  onInspectStateDelegation,
  onSelectBill,
  onAskAi,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, UserStance>>({});
  const [showResults, setShowResults] = useState<boolean>(false);
  const [rankBy, setRankBy] = useState<'size' | 'attendance'>('size');
  const [copiedBillId, setCopiedBillId] = useState<string | null>(null);

  const measures = useMemo<LiveMeasurePrompt[]>(() => {
    const seen = new Set<string>();
    const list: LiveMeasurePrompt[] = [];

    for (const vote of rollCallVotes) {
      const normalized = normalizeBillKey(vote.billId || vote.rollCallNum);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);

      const lowerResult = (vote.result || '').toLowerCase();
      let floorOutcome: 'Yea' | 'Nay' | null = null;
      if (lowerResult.includes('pass') || lowerResult.includes('agree') || vote.yeas > vote.nays) {
        floorOutcome = 'Yea';
      } else if (lowerResult.includes('fail') || lowerResult.includes('reject') || vote.nays > vote.yeas) {
        floorOutcome = 'Nay';
      }

      list.push({
        key: normalized,
        billId: vote.billId,
        title: vote.billTitle,
        chamber: vote.votedChamber,
        date: vote.date,
        description: `${vote.question}. ${vote.partyBreakdown}`,
        floorOutcome,
        tallyLabel: `${vote.result} (${vote.yeas} Yea – ${vote.nays} Nay)`,
      });

      if (list.length >= 5) break;
    }

    if (list.length < 5) {
      for (const acc of accomplishments) {
        const normalized = normalizeBillKey(acc.id || acc.title);
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);

        const lowerOutcome = (acc.outcome || '').toLowerCase();
        const floorOutcome: 'Yea' | 'Nay' | null =
          lowerOutcome.includes('enacted') ||
          lowerOutcome.includes('signed') ||
          lowerOutcome.includes('passed')
            ? 'Yea'
            : null;

        list.push({
          key: normalized,
          billId: acc.id,
          title: acc.title,
          chamber: acc.category || '119th Congress',
          date: acc.date,
          description: acc.synopsis || acc.impact,
          floorOutcome,
          tallyLabel: acc.outcome || 'Recorded Legislative Action',
        });

        if (list.length >= 5) break;
      }
    }

    return list;
  }, [rollCallVotes, accomplishments]);

  const rankedStates = useMemo(() => {
    const summaries = Object.keys(STATE_NAMES)
      .map((code) => computeStateDelegationSummary(code, legislators))
      .filter((s) => s.total > 0);

    return summaries.sort((a, b) => {
      if (rankBy === 'attendance') {
        return (b.avgAttendance || 0) - (a.avgAttendance || 0) || b.total - a.total;
      }
      return b.total - a.total || a.name.localeCompare(b.name);
    });
  }, [legislators, rankBy]);

  const currentMeasure = measures[stepIndex] || null;

  const handleRecordStance = (stance: UserStance) => {
    if (!currentMeasure) return;
    setAnswers((prev) => ({ ...prev, [currentMeasure.key]: stance }));
    if (stepIndex + 1 < measures.length) {
      setStepIndex((i) => i + 1);
    } else {
      setShowResults(true);
    }
  };

  const handleRestart = () => {
    setAnswers({});
    setStepIndex(0);
    setShowResults(false);
  };

  const floorAlignmentStats = useMemo(() => {
    let comparable = 0;
    let aligned = 0;

    for (const m of measures) {
      const stance = answers[m.key];
      if (!stance || stance === 'Skip' || !m.floorOutcome) continue;
      comparable += 1;
      if (stance === m.floorOutcome) aligned += 1;
    }

    return {
      comparable,
      aligned,
      percent: comparable > 0 ? Math.round((aligned / comparable) * 100) : null,
    };
  }, [measures, answers]);

  const stateLegislatorComparisons = useMemo(() => {
    const stateMembers = legislators.filter(
      (l) => String(l.state).toUpperCase() === selectedState.toUpperCase()
    );

    return stateMembers
      .map((leg) => {
        let matchedVotes = 0;
        let agreedVotes = 0;

        for (const m of measures) {
          const userStance = answers[m.key];
          if (!userStance || userStance === 'Skip') continue;
          const recorded = (leg.votingHistory || []).find(
            (vh) => normalizeBillKey(vh.billId) === m.key
          );
          if (recorded && (recorded.vote === 'Yea' || recorded.vote === 'Nay')) {
            matchedVotes += 1;
            if (recorded.vote === userStance) agreedVotes += 1;
          }
        }

        return {
          legislator: leg,
          matchedVotes,
          agreedVotes,
          percent: matchedVotes > 0 ? Math.round((agreedVotes / matchedVotes) * 100) : null,
        };
      })
      .sort((a, b) => b.matchedVotes - a.matchedVotes || (b.percent || -1) - (a.percent || -1));
  }, [legislators, selectedState, measures, answers]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Live Policy Stance Matchmaker */}
      <section
        aria-labelledby="policy-matchmaker-heading"
        className="lg:col-span-7 bg-[#FBF9F5] border-2 border-[#1A1A1A] p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b-2 border-[#1A1A1A]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
              Live 119th Congress Roll-Call Comparison
            </p>
            <h3
              id="policy-matchmaker-heading"
              className="text-xl sm:text-2xl font-bold text-[#1A1A1A]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Policy Stance Matchmaker
            </h3>
          </div>
          {measures.length > 0 && (
            <span className="text-xs font-mono uppercase text-stone-700">
              {showResults
                ? `${measures.length} Measures Reviewed`
                : `Measure ${stepIndex + 1} of ${measures.length}`}
            </span>
          )}
        </div>

        {measures.length === 0 ? (
          <div className="p-6 border border-stone-400 bg-[#FAF7F0] flex items-start gap-3 text-sm text-stone-700">
            <AlertCircle className="w-5 h-5 text-stone-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold text-[#1A1A1A]">No live roll-call votes available yet</p>
              <p className="mt-1">
                This matchmaker uses live 119th Congress floor votes and enacted legislation. Retry loading legislative feeds to compare your stances against official records.
              </p>
            </div>
          </div>
        ) : !showResults && currentMeasure ? (
          <div className="space-y-5">
            {/* Progress Bar */}
            <div className="h-2 w-full bg-stone-200 border border-[#1A1A1A] overflow-hidden">
              <div
                className="h-full bg-[#1A1A1A] transition-all"
                style={{ width: `${((stepIndex + 1) / measures.length) * 100}%` }}
              />
            </div>

            <div className="bg-[#FAF7F0] border border-[#1A1A1A] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2 py-0.5 bg-[#1A1A1A] text-[#FBF9F5] font-bold uppercase">
                  {currentMeasure.billId}
                </span>
                <span className="px-2 py-0.5 border border-stone-400 bg-[#FBF9F5] text-stone-800 uppercase">
                  {currentMeasure.chamber}
                </span>
                <span className="text-stone-600">{currentMeasure.date}</span>
              </div>

              <h4
                className="text-lg sm:text-xl font-bold text-[#1A1A1A] leading-snug"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {currentMeasure.title}
              </h4>

              <p className="text-sm text-stone-800 leading-relaxed">{currentMeasure.description}</p>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-300">
                {onSelectBill && (
                  <button
                    type="button"
                    onClick={() => onSelectBill(currentMeasure.billId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono uppercase font-bold border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <FileText className="w-3 h-3" aria-hidden="true" />
                    <span>Inspect Bill</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const ctx = buildBillAiContext({
                      id: currentMeasure.billId,
                      title: currentMeasure.title,
                      status: currentMeasure.tallyLabel,
                      summary: currentMeasure.description,
                      category: currentMeasure.chamber,
                    });
                    if (ctx.copyText && navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
                      setCopiedBillId(currentMeasure.billId);
                      setTimeout(() => setCopiedBillId(null), 2000);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono uppercase font-bold border border-stone-500 bg-[#FBF9F5] text-[#1A1A1A] hover:border-[#1A1A1A] hover:bg-stone-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  {copiedBillId === currentMeasure.billId ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-800" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                {onAskAi && (
                  <button
                    type="button"
                    onClick={() =>
                      onAskAi(
                        buildBillAiContext({
                          id: currentMeasure.billId,
                          title: currentMeasure.title,
                          status: currentMeasure.tallyLabel,
                          summary: currentMeasure.description,
                          category: currentMeasure.chamber,
                        })
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono uppercase font-bold border border-[#1A1A1A] bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <MessageSquare className="w-3 h-3" aria-hidden="true" />
                    <span>Ask AI</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleRecordStance('Yea')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-950 text-[#FBF9F5] border-2 border-emerald-950 text-xs font-mono uppercase tracking-wider font-bold hover:bg-emerald-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Vote Yea</span>
              </button>
              <button
                type="button"
                onClick={() => handleRecordStance('Nay')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-red-950 text-[#FBF9F5] border-2 border-red-950 text-xs font-mono uppercase tracking-wider font-bold hover:bg-red-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
              >
                <XCircle className="w-4 h-4" aria-hidden="true" />
                <span>Vote Nay</span>
              </button>
              <button
                type="button"
                onClick={() => handleRecordStance('Skip')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#FAF7F0] text-[#1A1A1A] border-2 border-[#1A1A1A] text-xs font-mono uppercase tracking-wider font-bold hover:bg-stone-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
                <span>Skip</span>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-stone-300">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 text-xs font-mono uppercase text-stone-700 hover:text-[#1A1A1A] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>
              {Object.keys(answers).length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowResults(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-mono uppercase font-bold text-[#1A1A1A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                >
                  <span>View Results Now</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Summary Metric */}
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
                  Agreement with 119th Congress Floor Majority
                </p>
                <p className="mt-1 text-3xl font-bold font-mono text-[#1A1A1A] tabular-nums">
                  {floorAlignmentStats.percent !== null ? `${floorAlignmentStats.percent}%` : 'No Votes Cast'}
                </p>
                <p className="text-xs font-mono text-stone-700 mt-0.5 tabular-nums">
                  Aligned on {floorAlignmentStats.aligned} of {floorAlignmentStats.comparable} answered floor measures
                </p>
              </div>
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-[#1A1A1A] bg-[#FBF9F5] text-xs font-mono uppercase tracking-wider font-bold hover:bg-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retake Comparison</span>
              </button>
            </div>

            {/* Measure-by-Measure Breakdown */}
            <div className="divide-y divide-stone-300 border border-stone-400 bg-[#FAF7F0]">
              {measures.map((m) => {
                const userStance = answers[m.key] || 'Skip';
                const aligned = userStance !== 'Skip' && m.floorOutcome && userStance === m.floorOutcome;
                return (
                  <div key={m.key} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-[#1A1A1A]">
                        {onSelectBill ? (
                          <button
                            type="button"
                            onClick={() => onSelectBill(m.billId)}
                            className="hover:underline cursor-pointer"
                          >
                            {m.billId}
                          </button>
                        ) : (
                          m.billId
                        )}{' '}
                        · <span className="font-normal text-stone-600">{m.tallyLabel}</span>
                      </p>
                      <p className="text-sm font-semibold text-[#1A1A1A] leading-snug mt-0.5">
                        {m.title}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-mono">
                      <span className="px-2 py-0.5 border border-stone-400 bg-[#FBF9F5] uppercase">
                        You: {userStance}
                      </span>
                      {userStance !== 'Skip' && m.floorOutcome && (
                        <span
                          className={`px-2 py-0.5 uppercase font-bold border ${
                            aligned
                              ? 'bg-emerald-950 text-[#FBF9F5] border-emerald-950'
                              : 'bg-red-950 text-[#FBF9F5] border-red-950'
                          }`}
                        >
                          {aligned ? 'Matched' : 'Diverged'}
                        </span>
                      )}
                      {onAskAi && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskAi(
                              buildBillAiContext({
                                id: m.billId,
                                title: m.title,
                                status: m.tallyLabel,
                                summary: m.description,
                                category: m.chamber,
                              })
                            )
                          }
                          aria-label={`Ask AI about ${m.billId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 uppercase font-bold cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" aria-hidden="true" />
                          <span>Ask AI</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active State Delegation Direct Roll-Call Matches */}
            <div className="pt-2">
              <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-2 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {STATE_NAMES[selectedState.toUpperCase()] || selectedState} Delegation Direct Vote Matches
                </span>
              </h4>
              {stateLegislatorComparisons.some((c) => c.matchedVotes > 0) ? (
                <div className="space-y-2">
                  {stateLegislatorComparisons
                    .filter((c) => c.matchedVotes > 0)
                    .slice(0, 6)
                    .map(({ legislator, matchedVotes, agreedVotes, percent }) => (
                      <div
                        key={legislator.id}
                        className="p-3 border border-stone-400 bg-[#FAF7F0] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border ${getPartyBadgeClasses(
                                legislator.party
                              )}`}
                            >
                              {normalizePartyCode(legislator.party)}
                            </span>
                            <span className="font-bold text-sm text-[#1A1A1A] truncate">
                              {legislator.name}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-stone-600 mt-0.5">
                            {legislator.chamber} · Matched on {agreedVotes}/{matchedVotes} recorded roll calls
                          </p>
                        </div>
                        <span className="font-mono font-bold text-sm text-[#1A1A1A] shrink-0">
                          {percent}%
                        </span>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="p-3.5 border border-stone-300 bg-[#FAF7F0] text-xs font-mono text-stone-700">
                  No direct individual roll-call vote IDs overlapped between these {measures.length} floor measures and the cached voting history for {STATE_NAMES[selectedState.toUpperCase()] || selectedState}. Individual votes are never fabricated when official roll-call matches are absent.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Real 50-State Delegation Overview Rail */}
      <aside
        aria-labelledby="delegation-directory-heading"
        className="lg:col-span-5 bg-[#FAF7F0] border-2 border-[#1A1A1A] flex flex-col"
      >
        <div className="p-4 border-b-2 border-[#1A1A1A] bg-[#F5F2EA] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="delegation-directory-heading"
              className="text-sm font-mono uppercase tracking-wider font-bold text-[#1A1A1A] flex items-center gap-1.5"
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
              <span>50-State Delegation Index</span>
            </h3>
            <span className="text-[11px] font-mono text-stone-600">{rankedStates.length} Active</span>
          </div>
          <div className="flex gap-2" role="group" aria-label="Sort state delegations">
            <button
              type="button"
              onClick={() => setRankBy('size')}
              aria-pressed={rankBy === 'size'}
              className={`flex-1 px-2.5 py-1.5 text-[11px] font-mono uppercase border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                rankBy === 'size'
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FBF9F5] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
              }`}
            >
              By Delegation Size
            </button>
            <button
              type="button"
              onClick={() => setRankBy('attendance')}
              aria-pressed={rankBy === 'attendance'}
              className={`flex-1 px-2.5 py-1.5 text-[11px] font-mono uppercase border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                rankBy === 'attendance'
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FBF9F5] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
              }`}
            >
              By Avg. Attendance
            </button>
          </div>
        </div>

        <div className="max-h-[460px] overflow-y-auto divide-y divide-stone-300">
          {rankedStates.map((st) => {
            const isSelected = st.code === selectedState.toUpperCase();
            return (
              <div
                key={st.code}
                className={`px-4 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                  isSelected ? 'bg-[#1A1A1A] text-[#FBF9F5]' : 'bg-[#FBF9F5] hover:bg-[#F5F2EA]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectState(st.code)}
                  className="flex-1 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <p className="text-sm font-bold truncate">
                    {st.name} ({st.code})
                  </p>
                  <p
                    className={`text-[11px] font-mono ${
                      isSelected ? 'text-stone-300' : 'text-stone-600'
                    }`}
                  >
                    {st.demCount}D / {st.repCount}R
                    {st.indCount > 0 ? ` / ${st.indCount}I` : ''} ·{' '}
                    {st.avgAttendance !== null ? `${st.avgAttendance}% att.` : 'N/A'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onInspectStateDelegation(st.code)}
                  className={`px-2 py-1 text-[10px] font-mono uppercase border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isSelected
                      ? 'border-stone-500 bg-stone-800 text-[#FBF9F5] hover:bg-stone-700'
                      : 'border-stone-400 bg-[#FAF7F0] text-[#1A1A1A] hover:border-[#1A1A1A]'
                  }`}
                >
                  {st.total} Seats
                </button>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
};
