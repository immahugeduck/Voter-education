import React, { useState, useEffect, useCallback } from "react";
import {
  Search,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Mail,
  Phone,
  ExternalLink,
  RefreshCw,
  Landmark,
  Star,
  MessageSquare,
  Copy,
  Check,
} from "lucide-react";
import { AiInquiryContext } from "../types";
import { STATE_NAMES, getInitials } from "./state-briefing/constants";

interface CivicOfficial {
  name: string;
  party?: string;
  photoUrl?: string;
  bioguideId?: string;
  state?: string;
  district?: string;
}

interface CivicOffice {
  name: string;
  officialIndices: number[];
}

interface CivicRepsResponse {
  normalizedInput?: {
    line1?: string;
    city?: string;
    state?: string;
    zip?: string;
  };
  divisions?: Record<string, { name?: string }>;
  state?: string;
  district?: string | null;
  offices?: CivicOffice[];
  officials?: CivicOfficial[];
}

interface VoterInformationProps {
  selectedLocalState: string;
  onStateChange: (stateCode: string) => void;
  followedLegislators?: string[];
  toggleFollowLegislator?: (id: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

export default function VoterInformation({
  selectedLocalState,
  onStateChange,
  followedLegislators = [],
  toggleFollowLegislator,
  onAskAi,
}: VoterInformationProps) {
  const [address, setAddress] = useState("");
  const [voterInfo, setVoterInfo] = useState<Record<string, any> | null>(null);
  const [repsData, setRepsData] = useState<CivicRepsResponse | null>(null);
  const [elections, setElections] = useState<Record<string, any>[]>([]);
  const [electionsError, setElectionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchElections = useCallback(async () => {
    setElectionsError(null);
    try {
      const resp = await fetch("/api/civic/elections");
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body?.error || `Elections feed returned HTTP ${resp.status}.`);
      }
      const data = await resp.json();
      setElections(Array.isArray(data?.elections) ? data.elections : []);
    } catch (err: unknown) {
      setElectionsError(err instanceof Error ? err.message : "Could not load active elections.");
    }
  }, []);

  useEffect(() => {
    fetchElections();
  }, [fetchElections]);

  const performLookup = useCallback(
    async (queryAddress: string) => {
      const trimmed = queryAddress.trim();
      if (!trimmed) return;

      setLoading(true);
      setError(null);
      setVoterInfo(null);
      setRepsData(null);

      try {
        const [voterResp, repsResp] = await Promise.all([
          fetch(`/api/civic/voterinfo?address=${encodeURIComponent(trimmed)}`),
          fetch(`/api/civic/reps?address=${encodeURIComponent(trimmed)}`),
        ]);

        const voterJson = await voterResp.json().catch(() => ({}));
        const repsJson = await repsResp.json().catch(() => ({}));

        let hasAnyData = false;
        const errors: string[] = [];

        if (repsResp.ok && repsJson && (repsJson.state || repsJson.officials)) {
          setRepsData(repsJson as CivicRepsResponse);
          hasAnyData = true;
          if (repsJson.state && STATE_NAMES[repsJson.state]) {
            onStateChange(repsJson.state);
          }
        } else if (!repsResp.ok) {
          errors.push(repsJson?.error || `District lookup failed (HTTP ${repsResp.status}).`);
        }

        if (voterResp.ok && voterJson) {
          setVoterInfo(voterJson);
          hasAnyData = true;
        } else if (!voterResp.ok) {
          errors.push(voterJson?.error || `Voter info lookup failed (HTTP ${voterResp.status}).`);
        }

        if (!hasAnyData) {
          setError(
            errors[0] ||
              'Could not verify that address. Please include street, city, and 2-letter state (e.g., "1600 Pennsylvania Ave NW, Washington, DC").'
          );
        }
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to the civic lookup service. Please retry."
        );
      } finally {
        setLoading(false);
      }
    },
    [onStateChange]
  );

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(address);
  };

  const buildOfficialAiContext = (official: CivicOfficial, officeName: string): AiInquiryContext => {
    const id = official.bioguideId || official.name;
    const copyLines = [
      `Official: ${official.name}`,
      `Office: ${officeName}`,
      official.party ? `Party: ${official.party}` : null,
      official.state ? `State: ${STATE_NAMES[official.state] || official.state}` : null,
      official.district ? `District: ${official.district}` : null,
      official.bioguideId ? `Bioguide ID: ${official.bioguideId}` : null,
    ].filter(Boolean);

    return {
      kind: "legislator",
      id,
      title: official.name,
      subtitle: `${officeName}${official.party ? ` · ${official.party}` : ""}`,
      summary: `${official.name} serves in ${officeName} for the 119th Congress.`,
      status: official.district ? `${official.state}-${official.district}` : official.state || "119th Congress",
      category: "Your Verified Representative",
      copyText: copyLines.join("\n"),
      suggestedPrompts: [
        `Summarize ${official.name}'s Liberty & Prosperity Index grade and recent voting record in the 119th Congress.`,
        `What key bills has ${official.name} sponsored or voted on recently?`,
        `What committees does ${official.name} serve on?`,
      ],
      raw: { ...official, officeName },
    };
  };

  const handleCopyOfficial = (official: CivicOfficial, officeName: string) => {
    const ctx = buildOfficialAiContext(official, officeName);
    if (ctx.copyText && navigator.clipboard) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      const key = official.bioguideId || official.name;
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Home Jurisdiction State Selector */}
      <section
        aria-labelledby="home-jurisdiction-heading"
        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 flex-1">
            <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-stone-700 inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-800" aria-hidden="true" />
              <span>Home Jurisdiction State</span>
            </p>
            <h1
              id="home-jurisdiction-heading"
              className="text-xl sm:text-2xl font-headline font-black text-[#1A1A1A]"
            >
              Voter Information &amp; 119th Congress District Lookup
            </h1>
            <p className="text-xs sm:text-sm font-serif text-stone-700 leading-relaxed max-w-2xl">
              Verify your 119th Congressional district, federal Senators &amp; Representative, upcoming election schedule, and polling places. Setting your state also tailors your Dashboard and State Briefing.
            </p>
          </div>

          <div className="bg-[#F5F2EA] p-4 border border-[#1A1A1A] shrink-0 w-full md:w-72 space-y-2">
            <label
              htmlFor="local-state-select-voter-info"
              className="text-[11px] font-mono text-stone-700 font-bold uppercase tracking-wider block"
            >
              Active Focus State
            </label>
            <select
              id="local-state-select-voter-info"
              value={selectedLocalState}
              onChange={(e) => onStateChange(e.target.value)}
              className="w-full bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] py-2 px-3 text-xs font-mono font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
            >
              {Object.entries(STATE_NAMES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name} ({code})
                </option>
              ))}
            </select>
            <p className="text-[11px] font-serif text-stone-700">
              Currently focused on <strong className="text-[#1A1A1A]">{STATE_NAMES[selectedLocalState] || selectedLocalState}</strong>.
            </p>
          </div>
        </div>
      </section>

      {/* Address Lookup Form */}
      <section
        aria-labelledby="address-lookup-heading"
        className="bg-[#FAF7F0] border-2 border-[#1A1A1A] shadow-xs"
      >
        <div className="p-4 sm:p-6 border-b border-stone-300 space-y-4">
          <div>
            <h2 id="address-lookup-heading" className="text-lg font-headline font-black text-[#1A1A1A]">
              Address &amp; Polling Lookup
            </h2>
            <p className="text-xs sm:text-sm font-serif text-stone-700 mt-1">
              Enter your registered street address, city, and state to cross-reference Google Civic Information and U.S. Census 119th Congressional District boundaries.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="voter-address-input" className="sr-only">
              Full registered street address including city and state
            </label>
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-600">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <input
                id="voter-address-input"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g., 1600 Pennsylvania Ave NW, Washington, DC or 1263 Pacific Ave, Santa Cruz, CA"
                disabled={loading}
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FBF9F5] border border-[#1A1A1A] text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !address.trim()}
              className="px-5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:opacity-50 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              {loading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span>Lookup District &amp; Ballot</span>
                </>
              )}
            </button>
          </form>

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 bg-[#F5F2EA] border border-stone-400 text-xs font-mono text-stone-800 flex items-center gap-2"
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#1A1A1A]" aria-hidden="true" />
              <span>Querying 119th Congressional District roster and voter election records...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                <div>
                  <h3 className="font-headline font-bold text-sm">Address Verification Failed</h3>
                  <p className="text-xs font-serif mt-0.5">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => performLookup(address)}
                className="px-3.5 py-2 bg-rose-900 text-[#FBF9F5] hover:bg-rose-800 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}
        </div>

        {/* Verified 119th Congress District & Representatives */}
        {repsData && (
          <div className="p-4 sm:p-6 border-b border-stone-300 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F5F2EA] border border-[#1A1A1A] p-4">
              <div className="space-y-1">
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Verified 119th Congress Jurisdiction</span>
                </p>
                <h3 className="text-base sm:text-lg font-headline font-black text-[#1A1A1A]">
                  {STATE_NAMES[repsData.state || ""] || repsData.state}
                  {repsData.district ? ` · Congressional District ${repsData.district}` : " · Federal Delegation"}
                </h3>
                {repsData.normalizedInput && (
                  <p className="text-xs font-mono text-stone-700">
                    Matched Address:{" "}
                    {[
                      repsData.normalizedInput.line1,
                      repsData.normalizedInput.city,
                      repsData.normalizedInput.state,
                      repsData.normalizedInput.zip,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                )}
              </div>
              <span className="px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] font-mono text-xs font-bold uppercase self-start sm:self-center shrink-0">
                {repsData.state}
                {repsData.district ? `-${repsData.district}` : ""}
              </span>
            </div>

            {Array.isArray(repsData.offices) && repsData.offices.length > 0 && Array.isArray(repsData.officials) && (
              <div className="space-y-4">
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-[#1A1A1A] flex items-center gap-1.5">
                  <Landmark className="h-4 w-4 text-amber-800" aria-hidden="true" />
                  <span>Your Verified Federal Representatives</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {repsData.offices.flatMap((office) =>
                    office.officialIndices.map((idx) => {
                      const official = repsData.officials?.[idx];
                      if (!official) return null;
                      const bioId = official.bioguideId;
                      const isFollowed = Boolean(bioId && followedLegislators.includes(bioId));
                      const copyId = bioId || official.name;

                      return (
                        <article
                          key={`${office.name}-${copyId}`}
                          className="bg-[#F5F2EA] border border-[#1A1A1A] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            {official.photoUrl ? (
                              <img
                                src={official.photoUrl}
                                alt={`Portrait of ${official.name}`}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                                className="w-12 h-14 object-cover border border-[#1A1A1A] bg-stone-200 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-14 border border-[#1A1A1A] bg-stone-200 flex items-center justify-center font-mono text-xs font-bold text-stone-800 shrink-0">
                                {getInitials(official.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-[10px] font-mono font-bold uppercase text-amber-900">
                                {office.name}
                              </p>
                              <h4 className="text-base font-headline font-black text-[#1A1A1A] leading-tight mt-0.5">
                                {official.name}
                              </h4>
                              {official.party && (
                                <p className="text-xs font-mono text-stone-700 mt-0.5">{official.party}</p>
                              )}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-stone-300 flex flex-wrap items-center gap-1.5">
                            {bioId && toggleFollowLegislator && (
                              <button
                                type="button"
                                aria-pressed={isFollowed}
                                onClick={() => toggleFollowLegislator(bioId)}
                                className={`flex-1 px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                                  isFollowed
                                    ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                                    : "bg-[#FBF9F5] text-[#1A1A1A] border-[#1A1A1A] hover:bg-stone-200"
                                }`}
                              >
                                <Star
                                  className={`h-3 w-3 ${isFollowed ? "fill-amber-400 text-amber-400" : ""}`}
                                  aria-hidden="true"
                                />
                                <span>{isFollowed ? "In Squad" : "Draft"}</span>
                              </button>
                            )}
                            {onAskAi && (
                              <button
                                type="button"
                                onClick={() => onAskAi(buildOfficialAiContext(official, office.name))}
                                className="px-2.5 py-1.5 bg-[#FBF9F5] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                              >
                                <MessageSquare className="h-3 w-3" aria-hidden="true" />
                                <span>Ask AI</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyOfficial(official, office.name)}
                              aria-label={`Copy details for ${official.name}`}
                              className="p-1.5 bg-[#FBF9F5] text-stone-800 border border-stone-400 hover:border-[#1A1A1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              {copiedKey === copyId ? (
                                <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Google Civic Voter Info Results */}
        {voterInfo && (
          <div className="p-4 sm:p-6 space-y-6">
            {voterInfo.noActiveElection && (
              <div className="space-y-4">
                <div className="p-4 bg-amber-50 border border-amber-900/50 text-amber-950 text-xs sm:text-sm flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-headline font-bold">No Active Election Published Right Now</p>
                    <p className="text-xs font-serif text-stone-800 mt-1">{voterInfo.message}</p>
                  </div>
                </div>
                {voterInfo.divisions && Object.keys(voterInfo.divisions).length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-stone-700">
                      Verified Civic &amp; Electoral Divisions
                    </h3>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {Object.entries(voterInfo.divisions).map(([ocdId, div]: [string, any]) => (
                        <div key={ocdId} className="p-3 bg-[#F5F2EA] border border-stone-400 text-xs">
                          <div className="font-headline font-bold text-[#1A1A1A]">{div?.name || ocdId}</div>
                          <div className="font-mono text-[10px] text-stone-600 mt-0.5 truncate">{ocdId}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {voterInfo.election && (
              <div className="bg-[#F5F2EA] border-2 border-[#1A1A1A] p-4 space-y-1">
                <p className="text-[11px] font-mono font-bold uppercase text-amber-900">Upcoming Election</p>
                <h3 className="font-headline font-black text-lg text-[#1A1A1A]">{voterInfo.election.name}</h3>
                <p className="text-xs font-mono text-stone-800">Election Day: {voterInfo.election.electionDay}</p>
              </div>
            )}

            {Array.isArray(voterInfo.pollingLocations) && voterInfo.pollingLocations.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-[#1A1A1A]">
                  Polling Locations
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {voterInfo.pollingLocations.map((loc: Record<string, any>, idx: number) => (
                    <div key={idx} className="border border-[#1A1A1A] p-4 bg-[#F5F2EA] text-xs space-y-1">
                      <div className="font-headline font-bold text-sm text-[#1A1A1A]">
                        {loc.address?.locationName || "Assigned Polling Place"}
                      </div>
                      <p className="font-serif text-stone-800">
                        {loc.address?.line1}
                        <br />
                        {loc.address?.city}, {loc.address?.state} {loc.address?.zip}
                      </p>
                      {loc.pollingHours && (
                        <p className="font-mono text-stone-700 pt-1">Hours: {loc.pollingHours}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {Array.isArray(voterInfo.state) && voterInfo.state.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-[#1A1A1A]">
                  State Election Administration
                </h3>
                {voterInfo.state.map((st: Record<string, any>, idx: number) => (
                  <div key={idx} className="border border-[#1A1A1A] p-4 bg-[#F5F2EA] space-y-2">
                    <div className="font-headline font-bold text-base text-[#1A1A1A]">{st.name}</div>
                    {st.electionAdministrationBody && (
                      <div className="space-y-2 text-xs">
                        <div className="font-serif text-stone-800">{st.electionAdministrationBody.name}</div>
                        <div className="flex flex-wrap gap-3">
                          {st.electionAdministrationBody.electionInfoUrl && (
                            <a
                              href={st.electionAdministrationBody.electionInfoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-bold text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Election Info</span>
                            </a>
                          )}
                          {st.electionAdministrationBody.electionRegistrationUrl && (
                            <a
                              href={st.electionAdministrationBody.electionRegistrationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-bold text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Register to Vote</span>
                            </a>
                          )}
                          {st.electionAdministrationBody.electionRegistrationConfirmationUrl && (
                            <a
                              href={st.electionAdministrationBody.electionRegistrationConfirmationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-bold text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Confirm Registration</span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(voterInfo.contests) && voterInfo.contests.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-[#1A1A1A]">
                  Ballot Contests ({voterInfo.contests.length})
                </h3>
                <div className="space-y-3">
                  {voterInfo.contests.map((contest: Record<string, any>, idx: number) => (
                    <div key={idx} className="border border-[#1A1A1A] bg-[#F5F2EA]">
                      <div className="px-4 py-2.5 border-b border-stone-400 bg-[#FAF7F0]">
                        <div className="font-headline font-bold text-sm text-[#1A1A1A]">
                          {contest.office || contest.referendumTitle}
                        </div>
                        {contest.type && (
                          <div className="text-[10px] font-mono text-stone-600 uppercase mt-0.5">{contest.type}</div>
                        )}
                      </div>

                      {Array.isArray(contest.candidates) && contest.candidates.length > 0 && (
                        <div className="p-4 divide-y divide-stone-300">
                          {contest.candidates.map((candidate: Record<string, any>, cIdx: number) => (
                            <div key={cIdx} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                              <div className="font-headline font-bold text-[#1A1A1A]">{candidate.name}</div>
                              {candidate.party && (
                                <div className="font-mono text-stone-700">{candidate.party}</div>
                              )}
                              <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px]">
                                {candidate.candidateUrl && (
                                  <a
                                    href={candidate.candidateUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    <span>Website</span>
                                  </a>
                                )}
                                {candidate.email && (
                                  <a
                                    href={`mailto:${candidate.email}`}
                                    className="inline-flex items-center gap-1 text-stone-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                                  >
                                    <Mail className="h-3 w-3" aria-hidden="true" />
                                    <span>Email</span>
                                  </a>
                                )}
                                {candidate.phone && (
                                  <a
                                    href={`tel:${candidate.phone}`}
                                    className="inline-flex items-center gap-1 text-stone-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                                  >
                                    <Phone className="h-3 w-3" aria-hidden="true" />
                                    <span>Phone</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {contest.referendumText && (
                        <div className="p-4 text-xs font-serif text-stone-800 space-y-2">
                          <p>{contest.referendumText}</p>
                          {contest.referendumUrl && (
                            <a
                              href={contest.referendumUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono font-bold text-amber-900 hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              <span>Read Official Text</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Active Elections Overview */}
      {!voterInfo && (
        <section
          aria-labelledby="active-elections-heading"
          className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-300 pb-3">
            <h2
              id="active-elections-heading"
              className="text-base font-headline font-black text-[#1A1A1A] flex items-center gap-2"
            >
              <ShieldCheck className="h-5 w-5 text-amber-800 shrink-0" aria-hidden="true" />
              <span>Currently Scheduled Civic Elections</span>
            </h2>
            <button
              type="button"
              onClick={fetchElections}
              className="px-2.5 py-1 border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>

          {electionsError ? (
            <div
              role="alert"
              className="p-3.5 bg-amber-50 border border-amber-900/50 text-xs font-serif text-amber-950 flex flex-wrap items-center justify-between gap-2"
            >
              <span>{electionsError}</span>
              <button
                type="button"
                onClick={fetchElections}
                className="font-mono font-bold uppercase underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Retry
              </button>
            </div>
          ) : elections.length === 0 ? (
            <p className="text-xs font-mono text-stone-600">
              No active federal or special election entries are currently listed in the civic feed.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {elections.map((election) => (
                <article
                  key={election.id}
                  className="p-3.5 border border-stone-400 bg-[#F5F2EA] flex flex-col justify-between gap-2"
                >
                  <h3 className="font-headline font-bold text-sm text-[#1A1A1A] line-clamp-2">
                    {election.name}
                  </h3>
                  <div className="text-[11px] font-mono text-stone-700 flex justify-between items-center pt-2 border-t border-stone-300">
                    <span>{election.electionDay}</span>
                    <span className="tabular-nums">ID: {election.id}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
