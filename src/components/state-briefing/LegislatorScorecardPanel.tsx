import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Star,
  Scale,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ChevronLeft,
  ChevronRight,
  Landmark,
  FileText,
  Users,
  MessageSquare,
  Copy,
  Check,
} from 'lucide-react';
import { AiInquiryContext, RollCallVote } from '../../types';
import { buildLegislatorAiContext } from '../../utils/aiContextBuilders';
import {
  LegislatorWithDistrict,
  STATE_NAMES,
  getInitials,
  getPartyBadgeClasses,
  getPartyFullName,
  normalizeBillKey,
  normalizePartyCode,
} from './constants';

interface LegislatorScorecardPanelProps {
  legislators: LegislatorWithDistrict[];
  rollCallVotes: RollCallVote[];
  selectedState: string;
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  initialFocusLegislatorId?: string | null;
  filterBySelectedStateInitially?: boolean;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

const PAGE_SIZE = 12;

export const LegislatorScorecardPanel: React.FC<LegislatorScorecardPanelProps> = ({
  legislators,
  rollCallVotes,
  selectedState,
  followedLegislators,
  toggleFollowLegislator,
  initialFocusLegislatorId,
  filterBySelectedStateInitially = false,
  onAskAi,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [chamberFilter, setChamberFilter] = useState<'All' | 'Senate' | 'House'>('All');
  const [partyFilter, setPartyFilter] = useState<'All' | 'D' | 'R' | 'I'>('All');
  const [stateOnly, setStateOnly] = useState<boolean>(filterBySelectedStateInitially);
  const [followedOnly, setFollowedOnly] = useState<boolean>(false);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [activeLegislatorId, setActiveLegislatorId] = useState<string | null>(
    initialFocusLegislatorId || null
  );
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    if (initialFocusLegislatorId) {
      setActiveLegislatorId(initialFocusLegislatorId);
      setCompareMode(false);
    }
  }, [initialFocusLegislatorId]);

  useEffect(() => {
    if (filterBySelectedStateInitially) {
      setStateOnly(true);
      setPage(1);
    }
  }, [filterBySelectedStateInitially, selectedState]);

  const votesByBillKey = useMemo(() => {
    const map = new Map<string, RollCallVote>();
    for (const v of rollCallVotes) {
      const key = normalizeBillKey(v.billId);
      if (key && !map.has(key)) map.set(key, v);
    }
    return map;
  }, [rollCallVotes]);

  const filteredLegislators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return legislators.filter((leg) => {
      if (stateOnly && String(leg.state).toUpperCase() !== selectedState.toUpperCase()) {
        return false;
      }
      if (followedOnly && !followedLegislators.includes(leg.id)) {
        return false;
      }
      if (chamberFilter !== 'All' && leg.chamber !== chamberFilter) {
        return false;
      }
      if (partyFilter !== 'All' && normalizePartyCode(leg.party) !== partyFilter) {
        return false;
      }
      if (q) {
        const stateFull = (STATE_NAMES[String(leg.state).toUpperCase()] || '').toLowerCase();
        const committees = (leg.committees || []).join(' ').toLowerCase();
        const matches =
          leg.name.toLowerCase().includes(q) ||
          String(leg.state).toLowerCase().includes(q) ||
          stateFull.includes(q) ||
          committees.includes(q) ||
          String(leg.district || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    legislators,
    searchQuery,
    chamberFilter,
    partyFilter,
    stateOnly,
    selectedState,
    followedOnly,
    followedLegislators,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLegislators.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredLegislators.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedLegislator = useMemo(() => {
    if (activeLegislatorId) {
      const found = legislators.find((l) => l.id === activeLegislatorId);
      if (found) return found;
    }
    return filteredLegislators[0] || legislators[0] || null;
  }, [activeLegislatorId, filteredLegislators, legislators]);

  const comparedLegislators = useMemo(
    () =>
      compareIds
        .map((id) => legislators.find((l) => l.id === id))
        .filter((item): item is LegislatorWithDistrict => Boolean(item)),
    [compareIds, legislators]
  );

  const handleToggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setChamberFilter('All');
    setPartyFilter('All');
    setStateOnly(false);
    setFollowedOnly(false);
    setPage(1);
  };

  const renderVoteIcon = (vote: string) => {
    const normalized = vote.toLowerCase();
    if (normalized === 'yea') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-900 shrink-0" aria-hidden="true" />;
    }
    if (normalized === 'nay') {
      return <XCircle className="w-3.5 h-3.5 text-red-900 shrink-0" aria-hidden="true" />;
    }
    return <MinusCircle className="w-3.5 h-3.5 text-stone-500 shrink-0" aria-hidden="true" />;
  };

  const renderScorecardDetail = (leg: LegislatorWithDistrict, compact = false) => {
    const isFollowed = followedLegislators.includes(leg.id);
    const bioguideUrl = `https://bioguide.congress.gov/search/bio/${encodeURIComponent(leg.id)}`;

    return (
      <article
        key={leg.id}
        aria-label={`Legislator scorecard for ${leg.name}`}
        className="bg-[#FBF9F5] border-2 border-[#1A1A1A] p-4 sm:p-6 space-y-5"
      >
        {/* Player Card Masthead */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-[#1A1A1A]">
          <div className="flex items-start gap-3.5">
            {leg.imageUrl ? (
              <img
                src={leg.imageUrl}
                alt={`Official portrait of ${leg.name}`}
                className="w-16 h-20 object-cover border-2 border-[#1A1A1A] bg-stone-200 shrink-0 grayscale-[15%]"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <div className="w-16 h-20 border-2 border-[#1A1A1A] bg-stone-200 flex items-center justify-center font-mono text-sm font-bold text-stone-700 shrink-0">
                {getInitials(leg.name)}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider border ${getPartyBadgeClasses(
                    leg.party
                  )}`}
                >
                  {getPartyFullName(leg.party)}
                </span>
                <span className="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider border border-stone-400 bg-[#FAF7F0] text-stone-800">
                  {leg.chamber}
                  {leg.chamber === 'House' && leg.district ? ` · District ${leg.district}` : ''}
                </span>
              </div>
              <h3
                className={`${compact ? 'text-xl' : 'text-2xl'} font-bold text-[#1A1A1A] leading-tight`}
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {leg.name}
              </h3>
              <p className="text-xs font-mono text-stone-600 mt-1">
                {STATE_NAMES[String(leg.state).toUpperCase()] || leg.state} ({leg.state}) · Bioguide ID:{' '}
                <span className="text-[#1A1A1A] font-semibold">{leg.id}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleFollowLegislator(leg.id)}
              aria-pressed={isFollowed}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                isFollowed
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FAF7F0] text-[#1A1A1A] border-[#1A1A1A] hover:bg-stone-200'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${isFollowed ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              <span>{isFollowed ? 'Following' : 'Follow'}</span>
            </button>
            {onAskAi && (
              <button
                type="button"
                onClick={() => onAskAi(buildLegislatorAiContext(leg))}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ask AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const ctx = buildLegislatorAiContext(leg);
                if (ctx.copyText && navigator.clipboard) {
                  navigator.clipboard.writeText(ctx.copyText).catch(() => {});
                  setCopiedId(leg.id);
                  setTimeout(() => setCopiedId((prev) => (prev === leg.id ? null : prev)), 2000);
                }
              }}
              aria-label={`Copy profile for ${leg.name}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-mono uppercase tracking-wider border border-stone-500 bg-[#FAF7F0] text-[#1A1A1A] hover:border-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              {copiedId === leg.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-800" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            <a
              href={bioguideUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-stone-500 bg-[#FAF7F0] text-[#1A1A1A] hover:border-[#1A1A1A] hover:bg-stone-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            >
              <span>Congress.gov</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Sports-Stat Metrics Grid */}
        <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-3`}>
          <div className="bg-[#FAF7F0] border border-stone-400 p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
              Floor Attendance
            </p>
            <p className="mt-1 text-2xl font-bold font-mono text-[#1A1A1A]">
              {typeof leg.attendanceRate === 'number' ? `${leg.attendanceRate}%` : 'N/A'}
            </p>
          </div>
          <div className="bg-[#FAF7F0] border border-stone-400 p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
              Bills Sponsored
            </p>
            <p className="mt-1 text-2xl font-bold font-mono text-[#1A1A1A]">
              {typeof leg.billsSponsored === 'number' ? leg.billsSponsored : 'N/A'}
            </p>
          </div>
          <div className="bg-[#FAF7F0] border border-stone-400 p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
              Bills Cosponsored
            </p>
            <p className="mt-1 text-2xl font-bold font-mono text-[#1A1A1A]">
              {typeof leg.billsCosponsored === 'number' ? leg.billsCosponsored : 'N/A'}
            </p>
          </div>
          <div className="bg-[#FAF7F0] border border-stone-400 p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
              Committees
            </p>
            <p className="mt-1 text-2xl font-bold font-mono text-[#1A1A1A]">
              {Array.isArray(leg.committees) ? leg.committees.length : 0}
            </p>
          </div>
        </div>

        {/* Standing Committees */}
        <div>
          <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-2 flex items-center gap-1.5">
            <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Committee Assignments</span>
          </h4>
          {Array.isArray(leg.committees) && leg.committees.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {leg.committees.map((committee) => (
                <span
                  key={committee}
                  className="px-2.5 py-1 text-xs font-mono bg-[#F5F2EA] border border-stone-400 text-stone-900"
                >
                  {committee}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs font-mono text-stone-600">
              No standing committee assignments listed in current directory.
            </p>
          )}
        </div>

        {/* Attendance Trend + Policy Index */}
        <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'} gap-4`}>
          {Array.isArray(leg.attendanceTrend) && leg.attendanceTrend.length > 0 && (
            <div className="bg-[#FAF7F0] border border-stone-400 p-4">
              <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-3">
                Annual Attendance Trend
              </h4>
              <div className="space-y-2">
                {leg.attendanceTrend.map((point) => (
                  <div key={point.year} className="flex items-center gap-2.5 text-xs font-mono">
                    <span className="w-10 text-stone-700 shrink-0">{point.year}</span>
                    <div className="flex-1 h-2.5 bg-stone-200 border border-stone-400 overflow-hidden">
                      <div
                        className="h-full bg-[#1A1A1A]"
                        style={{ width: `${Math.max(0, Math.min(100, point.rate))}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-bold text-[#1A1A1A] shrink-0">
                      {point.rate}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {leg.libertyProsperityIndex && (
            <div className="bg-[#FAF7F0] border border-stone-400 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700">
                  Legislative Impact Index
                </h4>
                <span className="sepia-stamp px-2 py-0.5 text-xs font-mono font-bold">
                  Grade {leg.libertyProsperityIndex.grade} ({leg.libertyProsperityIndex.overallScore}/100)
                </span>
              </div>
              <div className="space-y-1.5 text-xs font-mono text-stone-800">
                <div className="flex justify-between">
                  <span>Constituent Benefit</span>
                  <span className="font-bold">{leg.libertyProsperityIndex.constituentBenefit}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Constitutional Safeguard</span>
                  <span className="font-bold">{leg.libertyProsperityIndex.freedomSafeguard}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Economic &amp; Civic Wellbeing</span>
                  <span className="font-bold">{leg.libertyProsperityIndex.happinessPursuit}%</span>
                </div>
              </div>
              {leg.libertyProsperityIndex.summary && (
                <p className="mt-2.5 pt-2 border-t border-stone-300 text-xs text-stone-700 leading-relaxed">
                  {leg.libertyProsperityIndex.summary}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Recorded Roll-Call History */}
        <div>
          <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-2.5 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Recorded Legislative Voting Record</span>
          </h4>
          {Array.isArray(leg.votingHistory) && leg.votingHistory.length > 0 ? (
            <div className="divide-y divide-stone-300 border border-stone-400 bg-[#FAF7F0]">
              {leg.votingHistory.map((item, idx) => {
                const liveRollCall = votesByBillKey.get(normalizeBillKey(item.billId));
                return (
                  <div
                    key={`${item.billId}-${idx}`}
                    className="p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#1A1A1A] bg-[#F5F2EA] border border-stone-400 px-1.5 py-0.5">
                          {item.billId}
                        </span>
                        <span className="text-[11px] font-mono text-stone-600">{item.date}</span>
                        {liveRollCall && (
                          <span className="text-[11px] font-mono text-stone-700">
                            Floor: {liveRollCall.result} ({liveRollCall.yeas}–{liveRollCall.nays})
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#1A1A1A] leading-snug">
                        {item.billTitle}
                      </p>
                      {item.impact && (
                        <p className="mt-0.5 text-xs text-stone-700 leading-relaxed">{item.impact}</p>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-stone-400 bg-[#FBF9F5] font-mono text-xs font-bold uppercase text-[#1A1A1A] self-start shrink-0">
                      {renderVoteIcon(item.vote)}
                      <span>{item.vote}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 border border-stone-300 bg-[#FAF7F0] text-xs font-mono text-stone-600">
              No individual roll-call entries are attached to this legislator record yet.
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter & Compare Toolbar */}
      <section
        aria-label="Legislator directory filters"
        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 space-y-3"
      >
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="legislator-search" className="sr-only">
              Search lawmakers by name, state, district, or committee
            </label>
            <input
              id="legislator-search"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by lawmaker name, state, district, or committee..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="chamber-filter" className="sr-only">
              Filter by chamber
            </label>
            <select
              id="chamber-filter"
              value={chamberFilter}
              onChange={(e) => {
                setChamberFilter(e.target.value as 'All' | 'Senate' | 'House');
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-mono uppercase bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            >
              <option value="All">All Chambers</option>
              <option value="Senate">Senate</option>
              <option value="House">House</option>
            </select>

            <label htmlFor="party-filter" className="sr-only">
              Filter by party
            </label>
            <select
              id="party-filter"
              value={partyFilter}
              onChange={(e) => {
                setPartyFilter(e.target.value as 'All' | 'D' | 'R' | 'I');
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-mono uppercase bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            >
              <option value="All">All Parties</option>
              <option value="D">Democratic</option>
              <option value="R">Republican</option>
              <option value="I">Independent</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-300">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStateOnly((v) => !v);
                setPage(1);
              }}
              aria-pressed={stateOnly}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                stateOnly
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FBF9F5] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
              }`}
            >
              {selectedState.toUpperCase()} Only
            </button>

            <button
              type="button"
              onClick={() => {
                setFollowedOnly((v) => !v);
                setPage(1);
              }}
              aria-pressed={followedOnly}
              className={`px-3 py-1.5 text-xs font-mono uppercase tracking-wider border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                followedOnly
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FBF9F5] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
              }`}
            >
              Followed ({followedLegislators.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => {
                  const next = !v;
                  if (next && compareIds.length === 0 && selectedLegislator) {
                    setCompareIds([selectedLegislator.id]);
                  }
                  return next;
                });
              }}
              aria-pressed={compareMode}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
                compareMode
                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                  : 'bg-[#FBF9F5] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Compare ({compareIds.length}/2)</span>
            </button>
          </div>

          <p className="text-xs font-mono text-stone-600">
            Showing <strong className="text-[#1A1A1A]">{filteredLegislators.length}</strong> of{' '}
            {legislators.length} members
          </p>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Roster List */}
        <section
          aria-label="Congressional roster list"
          className="lg:col-span-4 bg-[#FAF7F0] border-2 border-[#1A1A1A] flex flex-col"
        >
          <div className="px-4 py-3 border-b-2 border-[#1A1A1A] flex items-center justify-between bg-[#F5F2EA]">
            <h3 className="text-xs font-mono uppercase tracking-wider font-bold text-[#1A1A1A] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>119th Congress Roster</span>
            </h3>
            {compareMode && (
              <span className="text-[11px] font-mono text-stone-700">Pick up to 2</span>
            )}
          </div>

          {filteredLegislators.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm text-stone-700">
                No lawmakers match your active search and filter criteria.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-stone-300">
                {pageItems.map((leg) => {
                  const isActive = !compareMode && selectedLegislator?.id === leg.id;
                  const isCompared = compareIds.includes(leg.id);
                  const isFollowed = followedLegislators.includes(leg.id);

                  return (
                    <li
                      key={leg.id}
                      className={`p-3 transition-colors ${
                        isActive || (compareMode && isCompared)
                          ? 'bg-[#1A1A1A] text-[#FBF9F5]'
                          : 'bg-[#FBF9F5] hover:bg-[#F5F2EA] text-[#1A1A1A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (compareMode) {
                              handleToggleCompare(leg.id);
                            } else {
                              setActiveLegislatorId(leg.id);
                            }
                          }}
                          className="flex-1 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border shrink-0 ${getPartyBadgeClasses(
                                leg.party
                              )}`}
                            >
                              {normalizePartyCode(leg.party)}
                            </span>
                            <span className="font-bold text-sm truncate">{leg.name}</span>
                          </div>
                          <p
                            className={`mt-1 text-[11px] font-mono ${
                              isActive || (compareMode && isCompared)
                                ? 'text-stone-300'
                                : 'text-stone-600'
                            }`}
                          >
                            {leg.chamber} · {leg.state}
                            {leg.chamber === 'House' && leg.district ? `-${leg.district}` : ''} ·{' '}
                            {leg.attendanceRate}% att.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleFollowLegislator(leg.id)}
                          aria-pressed={isFollowed}
                          aria-label={`${isFollowed ? 'Unfollow' : 'Follow'} ${leg.name}`}
                          className={`p-1.5 border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                            isActive || (compareMode && isCompared)
                              ? 'border-stone-500 bg-stone-800 text-[#FBF9F5]'
                              : 'border-stone-400 bg-[#FAF7F0] text-stone-700 hover:border-[#1A1A1A]'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isFollowed ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {totalPages > 1 && (
                <div className="px-3 py-2.5 border-t border-stone-300 bg-[#F5F2EA] flex items-center justify-between text-xs font-mono">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-500 bg-[#FBF9F5] disabled:opacity-40 hover:border-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="text-stone-700">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-500 bg-[#FBF9F5] disabled:opacity-40 hover:border-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Scorecard Detail / Side-by-Side Comparison */}
        <section aria-label="Legislator scorecard view" className="lg:col-span-8">
          {compareMode ? (
            comparedLegislators.length === 0 ? (
              <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-8 text-center text-sm text-stone-700">
                Select up to two lawmakers from the roster on the left to compare their 119th Congress records side by side.
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {comparedLegislators.map((leg) => renderScorecardDetail(leg, true))}
              </div>
            )
          ) : selectedLegislator ? (
            renderScorecardDetail(selectedLegislator, false)
          ) : (
            <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-8 text-center text-sm text-stone-700">
              Select a member of Congress to view their scorecard.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
