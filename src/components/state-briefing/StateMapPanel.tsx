import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Search,
  Navigation as NavigationIcon,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Star,
  ArrowRight,
  Building2,
  Users,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import { AiInquiryContext } from '../../types';
import { buildLegislatorAiContext } from '../../utils/aiContextBuilders';
import { useAuth } from '../../AuthContext';
import {
  CivicRepsResponse,
  LegislatorWithDistrict,
  STATE_GRID,
  STATE_NAMES,
  StateDelegationSummary,
  computeStateDelegationSummary,
  getInitials,
  getPartyBadgeClasses,
  getPartyFullName,
} from './constants';

interface StateMapPanelProps {
  legislators: LegislatorWithDistrict[];
  selectedState: string;
  onSelectState: (stateCode: string) => void;
  followedLegislators: string[];
  toggleFollowLegislator: (id: string) => void;
  onInspectStateDelegation: (stateCode: string) => void;
  onInspectLegislator: (legislatorId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

export const StateMapPanel: React.FC<StateMapPanelProps> = ({
  legislators,
  selectedState,
  onSelectState,
  followedLegislators,
  toggleFollowLegislator,
  onInspectStateDelegation,
  onInspectLegislator,
  onAskAi,
}) => {
  const { user, userProfile, updateLocation } = useAuth();
  const [addressQuery, setAddressQuery] = useState<string>('');
  const [repsResult, setRepsResult] = useState<CivicRepsResponse | null>(null);
  const [repsLoading, setRepsLoading] = useState<boolean>(false);
  const [repsError, setRepsError] = useState<string | null>(null);
  const [hasSearchedAddress, setHasSearchedAddress] = useState<boolean>(false);
  const [geoLoading, setGeoLoading] = useState<boolean>(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile?.address && !addressQuery) {
      setAddressQuery(String(userProfile.address));
    }
  }, [userProfile?.address, addressQuery]);

  const summariesByState = useMemo(() => {
    const map = new Map<string, StateDelegationSummary>();
    for (const code of Object.keys(STATE_NAMES)) {
      map.set(code, computeStateDelegationSummary(code, legislators));
    }
    return map;
  }, [legislators]);

  const activeSummary = useMemo(
    () =>
      summariesByState.get(selectedState.toUpperCase()) ||
      computeStateDelegationSummary(selectedState, legislators),
    [summariesByState, selectedState, legislators]
  );

  const runAddressLookup = async (rawAddress: string) => {
    const trimmed = rawAddress.trim();
    if (!trimmed) {
      setRepsError('Enter a street address, city/state, or ZIP code to identify your congressional district.');
      return;
    }

    setRepsLoading(true);
    setRepsError(null);
    setHasSearchedAddress(true);

    try {
      const response = await fetch(`/api/civic/reps?address=${encodeURIComponent(trimmed)}`);
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          payload?.error ||
            'Unable to resolve that address to a U.S. state or congressional district. Try including city and state (e.g., "1600 Pennsylvania Ave NW, Washington, DC").'
        );
      }

      const typed = payload as CivicRepsResponse;
      setRepsResult(typed);

      if (typed.state && STATE_NAMES[typed.state.toUpperCase()]) {
        const resolvedState = typed.state.toUpperCase();
        onSelectState(resolvedState);
        if (user) {
          updateLocation(resolvedState, trimmed).catch(() => {});
        }
      }
    } catch (err) {
      setRepsResult(null);
      setRepsError(
        err instanceof Error
          ? err.message
          : 'Address lookup failed. Please verify the address and try again.'
      );
    } finally {
      setRepsLoading(false);
    }
  };

  const handleAddressSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAddressLookup(addressQuery);
  };

  const handleDetectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoMessage('Browser geolocation is unavailable in this environment. Select a state on the map or enter your address.');
      return;
    }

    setGeoLoading(true);
    setGeoMessage(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const resp = await fetch(
            `/api/civic/reverse-geocode?lat=${encodeURIComponent(String(latitude))}&lon=${encodeURIComponent(String(longitude))}`
          );
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data?.state) {
            throw new Error('Could not resolve coordinates to a U.S. state.');
          }
          const code = String(data.state).toUpperCase();
          onSelectState(code);
          setGeoMessage(`Detected ${STATE_NAMES[code] || code} (${code}).`);
        } catch (err) {
          setGeoMessage(err instanceof Error ? err.message : 'Unable to determine state from coordinates.');
        } finally {
          setGeoLoading(false);
        }
      },
      () => {
        setGeoLoading(false);
        setGeoMessage('Location permission was declined. Select any state tile below or enter your address.');
      },
      { timeout: 8000 }
    );
  };

  const findRosterId = (bioguideId?: string, name?: string): string | null => {
    if (bioguideId) {
      const exact = legislators.find((l) => l.id === bioguideId);
      if (exact) return exact.id;
    }
    if (name) {
      const lower = name.toLowerCase();
      const byName = legislators.find((l) => l.name.toLowerCase() === lower);
      if (byName) return byName.id;
    }
    return bioguideId || null;
  };

  const getTileClasses = (code: string) => {
    const isSelected = code === selectedState.toUpperCase();
    const summary = summariesByState.get(code);

    if (isSelected) {
      return 'bg-[#1A1A1A] text-[#FBF9F5] border-2 border-[#1A1A1A] ring-2 ring-offset-1 ring-stone-900 font-bold shadow-sm';
    }
    if (!summary || summary.total === 0) {
      return 'bg-[#F5F2EA] text-stone-500 border border-stone-300 hover:border-stone-700';
    }
    if (summary.majorityParty === 'D') {
      return 'bg-blue-950/10 text-blue-950 border border-blue-900/40 hover:bg-blue-950/20 hover:border-blue-950';
    }
    if (summary.majorityParty === 'R') {
      return 'bg-red-950/10 text-red-950 border border-red-900/40 hover:bg-red-950/20 hover:border-red-950';
    }
    return 'bg-amber-900/10 text-stone-900 border border-amber-900/40 hover:bg-amber-900/20 hover:border-stone-900';
  };

  return (
    <div className="space-y-6">
      {/* Address & District Lookup Bar */}
      <section
        aria-labelledby="address-lookup-heading"
        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 pb-3 border-b border-stone-300">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
              District &amp; Delegation Lookup
            </p>
            <h3
              id="address-lookup-heading"
              className="text-lg sm:text-xl font-bold text-[#1A1A1A]"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              Find Your 119th Congress Representatives by Address
            </h3>
          </div>
          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={geoLoading}
            className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
          >
            {geoLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <NavigationIcon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{geoLoading ? 'Detecting State...' : 'Use My Location'}</span>
          </button>
        </div>

        <form onSubmit={handleAddressSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="civic-address-input" className="sr-only">
            Street address, city, state, or ZIP code
          </label>
          <div className="relative flex-1">
            <MapPin
              className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="civic-address-input"
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              placeholder="e.g., 1600 Pennsylvania Ave NW, Washington, DC 20500"
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
            />
          </div>
          <button
            type="submit"
            disabled={repsLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1A1A1A] text-[#FBF9F5] text-xs font-mono uppercase tracking-wider font-bold hover:bg-stone-800 disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
          >
            {repsLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{repsLoading ? 'Resolving...' : 'Lookup Delegation'}</span>
          </button>
        </form>

        {geoMessage && (
          <p role="status" className="mt-2.5 text-xs font-mono text-stone-700">
            {geoMessage}
          </p>
        )}

        {/* Address Lookup States */}
        {repsLoading && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 p-4 border border-stone-300 bg-[#FBF9F5] flex items-center gap-3 text-sm text-stone-700"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#1A1A1A] shrink-0" aria-hidden="true" />
            <span>Querying Google Civic &amp; U.S. Census district boundaries...</span>
          </div>
        )}

        {!repsLoading && repsError && (
          <div
            role="alert"
            className="mt-4 p-4 border-2 border-red-900 bg-red-950/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-red-950">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{repsError}</span>
            </div>
            <button
              type="button"
              onClick={() => runAddressLookup(addressQuery)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border border-red-900 bg-[#FBF9F5] text-red-950 hover:bg-red-950 hover:text-[#FBF9F5] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-900"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {!repsLoading && !repsError && hasSearchedAddress && repsResult && repsResult.officials.length === 0 && (
          <div className="mt-4 p-4 border border-stone-400 bg-[#FBF9F5] text-sm text-stone-700">
            No congressional representatives were matched for that address in the 119th Congress roster.
          </div>
        )}

        {!repsLoading && !repsError && repsResult && repsResult.officials.length > 0 && (
          <div className="mt-5 pt-4 border-t border-stone-300 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-stone-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-900 shrink-0" aria-hidden="true" />
                <span>
                  Resolved:{' '}
                  <strong className="text-[#1A1A1A]">
                    {STATE_NAMES[repsResult.state] || repsResult.state}
                    {repsResult.district ? ` — Congressional District ${repsResult.district}` : ''}
                  </strong>
                </span>
              </div>
              {repsResult.normalizedInput?.line1 && (
                <span className="text-xs font-mono text-stone-600">
                  {repsResult.normalizedInput.line1}
                  {repsResult.normalizedInput.city ? `, ${repsResult.normalizedInput.city}` : ''}
                  {repsResult.normalizedInput.state ? `, ${repsResult.normalizedInput.state}` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {repsResult.offices.flatMap((office) =>
                office.officialIndices.map((idx) => {
                  const official = repsResult.officials[idx];
                  if (!official) return null;
                  const rosterId = findRosterId(official.bioguideId, official.name);
                  const isFollowed = rosterId ? followedLegislators.includes(rosterId) : false;

                  return (
                    <div
                      key={`${office.name}-${official.name}-${idx}`}
                      className="bg-[#FBF9F5] border border-[#1A1A1A] p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        {official.photoUrl ? (
                          <img
                            src={official.photoUrl}
                            alt={`Official portrait of ${official.name}`}
                            className="w-12 h-14 object-cover border border-stone-400 bg-stone-200 shrink-0 grayscale-[20%]"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-12 h-14 border border-stone-400 bg-stone-200 flex items-center justify-center font-mono text-xs font-bold text-stone-700 shrink-0">
                            {getInitials(official.name)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600 truncate">
                            {office.name}
                          </p>
                          <p className="font-bold text-sm text-[#1A1A1A] leading-snug">
                            {official.name}
                          </p>
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider border ${getPartyBadgeClasses(
                              official.party
                            )}`}
                          >
                            {getPartyFullName(official.party)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-stone-200">
                        {rosterId && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleFollowLegislator(rosterId)}
                              aria-pressed={isFollowed}
                              className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono uppercase tracking-wider border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] whitespace-nowrap ${
                                isFollowed
                                  ? 'bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]'
                                  : 'bg-[#FAF7F0] text-[#1A1A1A] border-stone-400 hover:border-[#1A1A1A]'
                              }`}
                            >
                              <Star
                                className={`w-3.5 h-3.5 ${isFollowed ? 'fill-amber-400 text-amber-400' : ''}`}
                                aria-hidden="true"
                              />
                              <span>{isFollowed ? 'Following' : 'Follow'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectLegislator(rosterId)}
                              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] whitespace-nowrap"
                            >
                              <span>Scorecard</span>
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                            {onAskAi && (() => {
                              const matchedLeg = legislators.find((l) => l.id === rosterId);
                              if (!matchedLeg) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => onAskAi(buildLegislatorAiContext(matchedLeg))}
                                  aria-label={`Ask AI about ${matchedLeg.name}`}
                                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-mono uppercase tracking-wider border border-[#1A1A1A] bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3 h-3" aria-hidden="true" />
                                  <span>Ask AI</span>
                                </button>
                              );
                            })()}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>

      {/* Interactive 50-State + DC Delegation Map + Selected State Brief */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="national-map-heading"
          className="lg:col-span-7 bg-[#FBF9F5] border-2 border-[#1A1A1A] p-4 sm:p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3 mb-4 border-b border-stone-300">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
                119th Congress Delegation Balance
              </p>
              <h3
                id="national-map-heading"
                className="text-lg sm:text-xl font-bold text-[#1A1A1A]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                National State Roster Map
              </h3>
            </div>
            <p className="text-xs font-mono text-stone-600">
              Select a state to inspect its federal delegation
            </p>
          </div>

          <div className="overflow-x-auto pb-2 -mx-1 px-1">
            <div
              role="grid"
              aria-label="United States congressional delegation tile map"
              className="grid grid-cols-11 gap-1.5 min-w-[440px]"
            >
              {Array.from({ length: 8 }).map((_, rowIdx) =>
                Array.from({ length: 11 }).map((__, colIdx) => {
                  const tile = STATE_GRID.find((t) => t.row === rowIdx && t.col === colIdx);
                  if (!tile) {
                    return <div key={`empty-${rowIdx}-${colIdx}`} aria-hidden="true" className="aspect-square" />;
                  }
                  const summary = summariesByState.get(tile.code);
                  const isSelected = tile.code === selectedState.toUpperCase();

                  return (
                    <button
                      key={tile.code}
                      type="button"
                      onClick={() => onSelectState(tile.code)}
                      aria-pressed={isSelected}
                      aria-label={`${STATE_NAMES[tile.code] || tile.code}: ${
                        summary ? `${summary.total} members (${summary.demCount}D, ${summary.repCount}R)` : 'No roster data'
                      }`}
                      className={`aspect-square flex flex-col items-center justify-center text-[11px] sm:text-xs font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-1 ${getTileClasses(
                        tile.code
                      )}`}
                    >
                      <span className="leading-none font-bold">{tile.code}</span>
                      {summary && summary.total > 0 && (
                        <span className="text-[9px] leading-none mt-0.5 opacity-80">
                          {summary.total}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Map Legend */}
          <div className="mt-4 pt-3 border-t border-stone-300 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono text-stone-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 bg-blue-950/15 border border-blue-900/50 inline-block" aria-hidden="true" />
              Democratic Majority
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 bg-red-950/15 border border-red-900/50 inline-block" aria-hidden="true" />
              Republican Majority
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 bg-amber-900/15 border border-amber-900/50 inline-block" aria-hidden="true" />
              Split / Balanced
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 bg-[#1A1A1A] border border-[#1A1A1A] inline-block" aria-hidden="true" />
              Selected State
            </span>
          </div>
        </section>

        {/* Selected State Delegation Brief */}
        <aside
          aria-labelledby="selected-state-brief-heading"
          className="lg:col-span-5 bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-[#1A1A1A]">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-stone-600">
                Active State Briefing
              </p>
              <h3
                id="selected-state-brief-heading"
                className="text-2xl font-bold text-[#1A1A1A]"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {activeSummary.name} ({activeSummary.code})
              </h3>
            </div>
            <span className="sepia-stamp text-[11px] px-2 py-1 font-mono uppercase shrink-0">
              {activeSummary.total} {activeSummary.total === 1 ? 'Seat' : 'Seats'}
            </span>
          </div>

          {activeSummary.total === 0 ? (
            <div className="p-4 border border-stone-300 bg-[#FBF9F5] text-sm text-stone-700">
              No active 119th Congress voting members are currently listed for {activeSummary.name} in the loaded roster.
            </div>
          ) : (
            <>
              {/* Key Delegation Stats */}
              <div className="grid grid-cols-2 gap-3 tabular-nums">
                <div className="bg-[#FBF9F5] border border-stone-400 p-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
                    Chamber Split
                  </p>
                  <p className="mt-1 text-base font-bold font-mono text-[#1A1A1A]">
                    {activeSummary.senateCount} Sen · {activeSummary.houseCount} Rep
                  </p>
                </div>
                <div className="bg-[#FBF9F5] border border-stone-400 p-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
                    Party Makeup
                  </p>
                  <p className="mt-1 text-base font-bold font-mono text-[#1A1A1A]">
                    {activeSummary.demCount}D / {activeSummary.repCount}R
                    {activeSummary.indCount > 0 ? ` / ${activeSummary.indCount}I` : ''}
                  </p>
                </div>
                <div className="bg-[#FBF9F5] border border-stone-400 p-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
                    Avg. Attendance
                  </p>
                  <p className="mt-1 text-base font-bold font-mono text-[#1A1A1A]">
                    {activeSummary.avgAttendance !== null ? `${activeSummary.avgAttendance}%` : 'N/A'}
                  </p>
                </div>
                <div className="bg-[#FBF9F5] border border-stone-400 p-3">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-stone-600">
                    Avg. Sponsored Bills
                  </p>
                  <p className="mt-1 text-base font-bold font-mono text-[#1A1A1A]">
                    {activeSummary.avgBillsSponsored !== null ? activeSummary.avgBillsSponsored : 'N/A'}
                  </p>
                </div>
              </div>

              {/* Partisan Proportion Bar */}
              <div>
                <div className="flex justify-between text-[11px] font-mono uppercase text-stone-700 mb-1">
                  <span>Delegation Composition</span>
                  <span>
                    {activeSummary.majorityParty === 'D'
                      ? 'Democratic Majority'
                      : activeSummary.majorityParty === 'R'
                      ? 'Republican Majority'
                      : 'Split Delegation'}
                  </span>
                </div>
                <div
                  className="h-3 w-full flex border border-[#1A1A1A] bg-stone-200 overflow-hidden"
                  aria-label={`Party split: ${activeSummary.demCount} Democratic, ${activeSummary.repCount} Republican, ${activeSummary.indCount} Independent`}
                >
                  {activeSummary.demCount > 0 && (
                    <div
                      className="bg-blue-900 h-full"
                      style={{ width: `${(activeSummary.demCount / activeSummary.total) * 100}%` }}
                    />
                  )}
                  {activeSummary.indCount > 0 && (
                    <div
                      className="bg-amber-700 h-full"
                      style={{ width: `${(activeSummary.indCount / activeSummary.total) * 100}%` }}
                    />
                  )}
                  {activeSummary.repCount > 0 && (
                    <div
                      className="bg-red-900 h-full"
                      style={{ width: `${(activeSummary.repCount / activeSummary.total) * 100}%` }}
                    />
                  )}
                </div>
              </div>

              {/* U.S. Senators Quick Roster */}
              {activeSummary.senators.length > 0 && (
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-2 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>U.S. Senators ({activeSummary.senators.length})</span>
                  </h4>
                  <div className="space-y-2">
                    {activeSummary.senators.map((sen) => {
                      const isFollowed = followedLegislators.includes(sen.id);
                      return (
                        <div
                          key={sen.id}
                          className="bg-[#FBF9F5] border border-stone-400 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onInspectLegislator(sen.id)}
                              className="text-left font-bold text-sm text-[#1A1A1A] hover:underline truncate block max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                            >
                              {sen.name}
                            </button>
                            <p className="text-[11px] font-mono text-stone-600">
                              {getPartyFullName(sen.party)} · Attendance {sen.attendanceRate}%
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleFollowLegislator(sen.id)}
                            aria-pressed={isFollowed}
                            aria-label={`${isFollowed ? 'Unfollow' : 'Follow'} ${sen.name}`}
                            className="p-1.5 border border-stone-400 bg-[#FAF7F0] hover:border-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A]"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isFollowed ? 'fill-amber-500 text-amber-600' : 'text-stone-500'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Top Committees */}
              {activeSummary.topCommittees.length > 0 && (
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider font-bold text-stone-700 mb-2">
                    Key Committee Assignments
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {activeSummary.topCommittees.map((committee) => (
                      <span
                        key={committee}
                        className="px-2 py-0.5 text-[11px] font-mono bg-[#F5F2EA] border border-stone-400 text-stone-800"
                      >
                        {committee}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => onInspectStateDelegation(activeSummary.code)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1A1A1A] text-[#FBF9F5] text-xs font-mono uppercase tracking-wider font-bold hover:bg-stone-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A1A1A] focus-visible:ring-offset-2"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Inspect All {activeSummary.total} {activeSummary.code} Scorecards</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
