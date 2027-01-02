import React, { useCallback, useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Users,
  Scale,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Database,
} from 'lucide-react';
import { Accomplishment, AiInquiryContext, RollCallVote } from '../types';
import {
  getFirebaseBaseline,
  getLastPulledLocalSnapshot,
  saveLastPulledLocalSnapshot,
} from '../services/firebaseBackupService';
import { LegislatorWithDistrict, STATE_NAMES } from './state-briefing/constants';
import { StateMapPanel } from './state-briefing/StateMapPanel';
import { LegislatorScorecardPanel } from './state-briefing/LegislatorScorecardPanel';
import { AlignmentQuizPanel } from './state-briefing/AlignmentQuizPanel';

interface StateBriefingProps {
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  selectedLocalState: string;
  onStateChange: (stateCode: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
  onSelectBill?: (billId: string) => void;
}

type BriefingTab = 'map' | 'scorecards' | 'matchmaker';

export const StateBriefing: React.FC<StateBriefingProps> = ({
  followedLegislators,
  toggleFollowLegislator,
  selectedLocalState,
  onStateChange,
  onAskAi,
  onSelectBill,
}) => {
  const [activeTab, setActiveTab] = useState<BriefingTab>('map');
  const [legislators, setLegislators] = useState<LegislatorWithDistrict[]>([]);
  const [rollCallVotes, setRollCallVotes] = useState<RollCallVote[]>([]);
  const [accomplishments, setAccomplishments] = useState<Accomplishment[]>([]);
  const [dataSourceLabel, setDataSourceLabel] = useState<string>('119th Congress Live Roster');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedLegislatorId, setFocusedLegislatorId] = useState<string | null>(null);
  const [filterScorecardsToState, setFilterScorecardsToState] = useState<boolean>(false);

  const loadBriefingData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [legRes, votesRes, accRes] = await Promise.allSettled([
        fetch('/api/legislation/legislators').then(async (r) => {
          if (!r.ok) throw new Error(`Legislators feed returned HTTP ${r.status}`);
          return r.json();
        }),
        fetch('/api/legislation/votes').then(async (r) => {
          if (!r.ok) throw new Error(`Votes feed returned HTTP ${r.status}`);
          return r.json();
        }),
        fetch('/api/legislation/accomplishments').then(async (r) => {
          if (!r.ok) throw new Error(`Accomplishments feed returned HTTP ${r.status}`);
          return r.json();
        }),
      ]);

      let resolvedLegislators: LegislatorWithDistrict[] = [];
      let sourceText = '119th Congress Live Roster';

      if (legRes.status === 'fulfilled' && Array.isArray(legRes.value?.data)) {
        resolvedLegislators = legRes.value.data;
        if (legRes.value?.source) sourceText = String(legRes.value.source);
        saveLastPulledLocalSnapshot('legislators', resolvedLegislators);
      } else {
        const cachedLegs = getLastPulledLocalSnapshot<LegislatorWithDistrict[]>('legislators');
        if (cachedLegs && cachedLegs.length > 0) {
          resolvedLegislators = cachedLegs;
          sourceText = 'Local Cached Roster';
        }
      }

      let resolvedVotes: RollCallVote[] = [];
      if (votesRes.status === 'fulfilled' && Array.isArray(votesRes.value?.data)) {
        resolvedVotes = votesRes.value.data;
      } else {
        const baselineVotes = await getFirebaseBaseline<RollCallVote>('votes').catch(() => null);
        if (baselineVotes) resolvedVotes = baselineVotes;
      }

      let resolvedAccs: Accomplishment[] = [];
      if (accRes.status === 'fulfilled' && Array.isArray(accRes.value?.data)) {
        resolvedAccs = accRes.value.data;
      } else {
        const baselineAcc = await getFirebaseBaseline<Accomplishment>('accomplishments').catch(
          () => null
        );
        if (baselineAcc) resolvedAccs = baselineAcc;
      }

      if (resolvedLegislators.length === 0) {
        throw new Error(
          'Unable to load the 119th Congress legislator roster from live API or Firestore baseline.'
        );
      }

      setLegislators(resolvedLegislators);
      setRollCallVotes(resolvedVotes);
      setAccomplishments(resolvedAccs);
      setDataSourceLabel(sourceText);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load state briefing and congressional roster data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBriefingData();
  }, [loadBriefingData]);

  const handleInspectStateDelegation = (stateCode: string) => {
    onStateChange(stateCode);
    setFocusedLegislatorId(null);
    setFilterScorecardsToState(true);
    setActiveTab('scorecards');
  };

  const handleInspectLegislator = (legislatorId: string) => {
    setFocusedLegislatorId(legislatorId);
    setFilterScorecardsToState(false);
    setActiveTab('scorecards');
  };

  const normalizedState = (selectedLocalState || 'CA').toUpperCase();
  const stateName = STATE_NAMES[normalizedState] || normalizedState;

  return (
    <div className="space-y-6">
      {/* Broadsheet Section Masthead */}
      <header className="border-b-4 border-double border-[#1A1A1A] pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-stone-600">
            Section II · State Delegations &amp; Congressional Records
          </p>
          <h2
            className="text-2xl sm:text-3xl font-bold text-[#1A1A1A] mt-1"
            style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
          >
            State &amp; Delegation Briefing — {stateName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono uppercase border border-stone-400 bg-[#FAF7F0] text-stone-700">
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{dataSourceLabel}</span>
          </span>
          <button
            type="button"
            onClick={loadBriefingData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh Roster</span>
          </button>
        </div>
      </header>

      {/* Accessible Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="State Briefing views"
        className="flex flex-wrap border-b-2 border-[#1A1A1A] gap-1"
      >
        <button
          id="tab-state-map"
          type="button"
          role="tab"
          aria-selected={activeTab === 'map'}
          aria-controls="panel-state-map"
          onClick={() => setActiveTab('map')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider font-bold border-t-2 border-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
            activeTab === 'map'
              ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
              : 'bg-[#FAF7F0] text-stone-700 border-stone-400 hover:text-[#1A1A1A] hover:border-[#1A1A1A]'
          }`}
        >
          <MapIcon className="w-4 h-4" aria-hidden="true" />
          <span>Map &amp; Address Lookup</span>
        </button>

        <button
          id="tab-scorecards"
          type="button"
          role="tab"
          aria-selected={activeTab === 'scorecards'}
          aria-controls="panel-scorecards"
          onClick={() => setActiveTab('scorecards')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider font-bold border-t-2 border-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
            activeTab === 'scorecards'
              ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
              : 'bg-[#FAF7F0] text-stone-700 border-stone-400 hover:text-[#1A1A1A] hover:border-[#1A1A1A]'
          }`}
        >
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Legislator Scorecards ({legislators.length})</span>
        </button>

        <button
          id="tab-matchmaker"
          type="button"
          role="tab"
          aria-selected={activeTab === 'matchmaker'}
          aria-controls="panel-matchmaker"
          onClick={() => setActiveTab('matchmaker')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider font-bold border-t-2 border-x-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] ${
            activeTab === 'matchmaker'
              ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
              : 'bg-[#FAF7F0] text-stone-700 border-stone-400 hover:text-[#1A1A1A] hover:border-[#1A1A1A]'
          }`}
        >
          <Scale className="w-4 h-4" aria-hidden="true" />
          <span>Live Policy Matchmaker</span>
        </button>
      </div>

      {/* Unified Loading / Error / Empty States */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-10 flex flex-col items-center justify-center text-center gap-3"
        >
          <Loader2 className="w-8 h-8 animate-spin text-[#1A1A1A]" aria-hidden="true" />
          <p className="font-mono text-xs uppercase tracking-widest text-stone-700">
            Loading 119th Congress Delegation Roster &amp; Roll-Call Records...
          </p>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-red-950/5 border-2 border-red-900 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-red-950">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-bold text-base">Congressional Roster Unavailable</h3>
              <p className="text-sm mt-1">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadBriefingData}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-mono uppercase tracking-wider font-bold border-2 border-red-900 bg-[#FBF9F5] text-red-950 hover:bg-red-950 hover:text-[#FBF9F5] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-900"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : legislators.length === 0 ? (
        <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-8 text-center space-y-3">
          <p className="text-sm text-stone-700">
            No 119th Congress lawmakers were returned from the legislative feed.
          </p>
          <button
            type="button"
            onClick={loadBriefingData}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reload Roster</span>
          </button>
        </div>
      ) : (
        <>
          {activeTab === 'map' && (
            <div id="panel-state-map" role="tabpanel" aria-labelledby="tab-state-map">
              <StateMapPanel
                legislators={legislators}
                selectedState={normalizedState}
                onSelectState={onStateChange}
                followedLegislators={followedLegislators}
                toggleFollowLegislator={toggleFollowLegislator}
                onInspectStateDelegation={handleInspectStateDelegation}
                onInspectLegislator={handleInspectLegislator}
                onAskAi={onAskAi}
              />
            </div>
          )}

          {activeTab === 'scorecards' && (
            <div id="panel-scorecards" role="tabpanel" aria-labelledby="tab-scorecards">
              <LegislatorScorecardPanel
                legislators={legislators}
                rollCallVotes={rollCallVotes}
                selectedState={normalizedState}
                followedLegislators={followedLegislators}
                toggleFollowLegislator={toggleFollowLegislator}
                initialFocusLegislatorId={focusedLegislatorId}
                filterBySelectedStateInitially={filterScorecardsToState}
                onAskAi={onAskAi}
              />
            </div>
          )}

          {activeTab === 'matchmaker' && (
            <div id="panel-matchmaker" role="tabpanel" aria-labelledby="tab-matchmaker">
              <AlignmentQuizPanel
                legislators={legislators}
                rollCallVotes={rollCallVotes}
                accomplishments={accomplishments}
                selectedState={normalizedState}
                onSelectState={onStateChange}
                onInspectStateDelegation={handleInspectStateDelegation}
                onSelectBill={onSelectBill}
                onAskAi={onAskAi}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default StateBriefing;
