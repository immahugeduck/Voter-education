import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Vote,
  CheckCircle2,
  XCircle,
  Scale,
  MessageSquare,
  RefreshCw,
  AlertTriangle,
  Loader2,
  Landmark,
  ShieldCheck,
  ExternalLink,
  UserCheck,
  Clock,
  Copy,
  Check,
  FileText
} from "lucide-react";
import { Accomplishment, AiInquiryContext, LegislatorScorecard, RollCallVote, UpcomingVoteAlert } from "../types";
import { useAuth } from "../AuthContext";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, doc, setDoc, query, where, limit, getDocs, serverTimestamp } from "firebase/firestore";
import { getFirebaseBaseline } from "../services/firebaseBackupService";
import { buildBillAiContext } from "../utils/aiContextBuilders";

interface LiveBallotItem {
  id: string;
  title: string;
  summary: string;
  category: string;
  officialStatus: string;
  date?: string;
  impact?: string;
  tags?: string[];
  billUrl?: string;
  sourceLabel: "Accomplishment" | "Scheduled Floor Alert" | "Roll Call Vote";
  rollCall?: RollCallVote;
  alertPredictions?: UpcomingVoteAlert["predictedVotes"];
}

interface CitizensConsensusProps {
  followedLegislators?: string[];
  onSelectBill?: (billId: string) => void;
  onAskAi?: (ctx: AiInquiryContext) => void;
}

function normalizeBillKey(id: string): string {
  return String(id || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export default function CitizensConsensus({
  followedLegislators = [],
  onSelectBill,
  onAskAi,
}: CitizensConsensusProps) {
  const { user, signInWithGoogle } = useAuth();
  const [ballotItems, setBallotItems] = useState<LiveBallotItem[]>([]);
  const [legislators, setLegislators] = useState<LegislatorScorecard[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string>("All");
  const [feedSourceNote, setFeedSourceNote] = useState<string>("119th Congress Live Feeds");
  const [copiedBillId, setCopiedBillId] = useState<string | null>(null);

  // User ballots & personal notes (local fallback + Firestore sync for signed-in users)
  const [userVotes, setUserVotes] = useState<Record<string, "yea" | "nay">>({});
  const [savingBillId, setSavingBillId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [userNotes, setUserNotes] = useState<Record<string, { note: string; author: string; date: string }[]>>({});
  const [newNoteText, setNewNoteText] = useState<Record<string, string>>({});
  const [userNameInput, setUserNameInput] = useState<string>("Citizen Voter");

  // Load local ballots/notes on mount
  useEffect(() => {
    try {
      const savedVotes = localStorage.getItem("capitoltrack_user_votes");
      if (savedVotes) {
        const parsed = JSON.parse(savedVotes);
        if (parsed && typeof parsed === "object") {
          const normalized: Record<string, "yea" | "nay"> = {};
          for (const [k, v] of Object.entries(parsed)) {
            const lower = String(v || "").toLowerCase();
            if (lower === "yea" || lower === "nay") {
              normalized[k] = lower;
            }
          }
          setUserVotes(normalized);
        }
      }
    } catch {
      localStorage.removeItem("capitoltrack_user_votes");
    }

    try {
      const savedNotes = localStorage.getItem("capitoltrack_user_comments");
      if (savedNotes) {
        const parsed = JSON.parse(savedNotes);
        if (parsed && typeof parsed === "object") {
          setUserNotes(parsed);
        }
      }
    } catch {
      localStorage.removeItem("capitoltrack_user_comments");
    }

    const savedName = localStorage.getItem("capitoltrack_user_citizen_name");
    if (savedName) {
      setUserNameInput(savedName);
    }
  }, []);

  // Hydrate authenticated user's persisted votes from Firestore /votes/{voteId}
  useEffect(() => {
    let active = true;
    const fetchFirebaseVotes = async () => {
      if (!user) return;
      try {
        const q = query(collection(db, "votes"), where("userId", "==", user.uid), limit(50));
        const querySnapshot = await getDocs(q);
        const cloudVotes: Record<string, "yea" | "nay"> = {};
        querySnapshot.forEach(docSnap => {
          const data = docSnap.data();
          if (data.billId && typeof data.vote === "string") {
            const normalized = data.vote.toLowerCase();
            if (normalized === "yea" || normalized === "nay") {
              cloudVotes[data.billId] = normalized;
            }
          }
        });
        if (active && Object.keys(cloudVotes).length > 0) {
          setUserVotes(prev => {
            const merged = { ...prev, ...cloudVotes };
            try {
              localStorage.setItem("capitoltrack_user_votes", JSON.stringify(merged));
            } catch {
              // Ignore storage limits
            }
            return merged;
          });
        }
      } catch (e) {
        try {
          handleFirestoreError(e, OperationType.LIST, "votes");
        } catch {
          // Graceful localStorage fallback
        }
      }
    };
    fetchFirebaseVotes();
    return () => {
      active = false;
    };
  }, [user]);

  const loadLiveBallotData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [accRes, alertsRes, votesRes, legsRes] = await Promise.allSettled([
        fetch("/api/legislation/accomplishments"),
        fetch("/api/legislation/alerts"),
        fetch("/api/legislation/votes"),
        fetch("/api/legislation/legislators")
      ]);

      let accomplishments: Accomplishment[] = [];
      let alerts: UpcomingVoteAlert[] = [];
      let votes: RollCallVote[] = [];
      let loadedLegs: LegislatorScorecard[] = [];
      let sourcesUsed: string[] = [];

      if (accRes.status === "fulfilled" && accRes.value.ok) {
        const json = await accRes.value.json();
        if (Array.isArray(json.data) && json.data.length > 0) {
          accomplishments = json.data;
          sourcesUsed.push("Legislation Docket");
        }
      }

      if (alertsRes.status === "fulfilled" && alertsRes.value.ok) {
        const json = await alertsRes.value.json();
        if (Array.isArray(json.data) && json.data.length > 0) {
          alerts = json.data;
          sourcesUsed.push("Floor Alerts");
        }
      }

      if (votesRes.status === "fulfilled" && votesRes.value.ok) {
        const json = await votesRes.value.json();
        if (Array.isArray(json.data) && json.data.length > 0) {
          votes = json.data;
          sourcesUsed.push(json.source === "congress.gov" ? "Congress.gov" : json.source === "govtrack" ? "GovTrack" : "Roll Calls");
        }
      }

      if (legsRes.status === "fulfilled" && legsRes.value.ok) {
        const json = await legsRes.value.json();
        if (Array.isArray(json.data)) {
          loadedLegs = json.data;
        }
      }

      // If both primary endpoints returned empty, attempt Firestore baseline read
      if (accomplishments.length === 0 && alerts.length === 0 && votes.length === 0) {
        const [fbAcc, fbAlerts, fbVotes] = await Promise.all([
          getFirebaseBaseline<Accomplishment>("accomplishments"),
          getFirebaseBaseline<UpcomingVoteAlert>("alerts"),
          getFirebaseBaseline<RollCallVote>("votes")
        ]);
        if (fbAcc) accomplishments = fbAcc;
        if (fbAlerts) alerts = fbAlerts;
        if (fbVotes) votes = fbVotes;
        if (accomplishments.length > 0 || alerts.length > 0 || votes.length > 0) {
          sourcesUsed = ["Firestore Baseline Archive"];
        }
      }

      // Build unified, deduplicated ballot docket exclusively from live 119th Congress records
      const votesByKey = new Map<string, RollCallVote>();
      for (const v of votes) {
        const key = normalizeBillKey(v.billId);
        if (key && !votesByKey.has(key)) {
          votesByKey.set(key, v);
        }
      }

      const seen = new Set<string>();
      const unified: LiveBallotItem[] = [];

      // 1. Accomplishments (with matched roll-call floor tallies when available)
      for (const acc of accomplishments) {
        const key = normalizeBillKey(acc.id);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        unified.push({
          id: acc.id,
          title: acc.title,
          summary: acc.synopsis,
          category: acc.category || "119th Congress",
          officialStatus: acc.outcome || "Active Legislation",
          date: acc.date,
          impact: acc.impact,
          tags: acc.tags || [],
          sourceLabel: "Accomplishment",
          rollCall: votesByKey.get(key)
        });
      }

      // 2. Scheduled Upcoming Vote Alerts
      for (const alert of alerts) {
        const key = normalizeBillKey(alert.billId);
        if (!key) continue;
        if (seen.has(key)) {
          // Attach scheduled alert predictions & URL to existing item
          const existing = unified.find(u => normalizeBillKey(u.id) === key);
          if (existing) {
            existing.alertPredictions = alert.predictedVotes;
            if (alert.billUrl && !existing.billUrl) existing.billUrl = alert.billUrl;
          }
          continue;
        }
        seen.add(key);
        unified.push({
          id: alert.billId,
          title: alert.billTitle,
          summary: alert.plainSummary,
          category: `${alert.importance || "Active"} Floor Docket`,
          officialStatus: `Scheduled: ${alert.scheduledTime}`,
          billUrl: alert.billUrl,
          sourceLabel: "Scheduled Floor Alert",
          rollCall: votesByKey.get(key),
          alertPredictions: alert.predictedVotes
        });
      }

      // 3. Additional live roll-call votes not yet in the docket (up to 10 total items)
      for (const vote of votes) {
        if (unified.length >= 10) break;
        const key = normalizeBillKey(vote.billId);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        unified.push({
          id: vote.billId,
          title: vote.billTitle,
          summary: `${vote.question} (${vote.votedChamber}, Roll Call #${vote.rollCallNum}). ${vote.partyBreakdown || ""}`.trim(),
          category: `${vote.votedChamber} Floor Roll Call`,
          officialStatus: `${vote.result} (${vote.date})`,
          date: vote.date,
          sourceLabel: "Roll Call Vote",
          rollCall: vote
        });
      }

      setBallotItems(unified);
      setLegislators(loadedLegs);
      setFeedSourceNote(sourcesUsed.length > 0 ? sourcesUsed.join(" · ") : "119th Congress Docket");

      if (unified.length === 0) {
        setError("No active 119th Congress legislation or roll-call votes were returned by the live wire.");
      }
    } catch (err: any) {
      setError(err?.message || "Unable to load 119th Congress ballot items. Please retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveBallotData();
  }, [loadLiveBallotData]);

  const handleCastVote = async (billId: string, vote: "yea" | "nay") => {
    const updatedVotes: Record<string, "yea" | "nay"> = { ...userVotes, [billId]: vote };
    setUserVotes(updatedVotes);
    try {
      localStorage.setItem("capitoltrack_user_votes", JSON.stringify(updatedVotes));
    } catch {
      // Ignore storage quota errors
    }

    if (user) {
      setSavingBillId(billId);
      setSyncNotice(null);
      const safeBillId = billId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
      const voteId = `${user.uid}_${safeBillId}`.slice(0, 128);
      try {
        await setDoc(
          doc(db, "votes", voteId),
          {
            userId: user.uid,
            billId: billId.slice(0, 128),
            vote,
            timestamp: serverTimestamp()
          },
          { merge: true }
        );
        setSyncNotice(`Ballot on ${billId} synced to your authenticated Firestore ledger.`);
      } catch (err: any) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `votes/${voteId}`);
        } catch {
          // Local cache retained; display non-blocking notice
        }
        setSyncNotice(`Saved locally. Cloud Firestore sync unavailable: ${err?.message || "check connection"}`);
      } finally {
        setSavingBillId(null);
      }
    } else {
      setSyncNotice(`Ballot on ${billId} saved locally in this browser. Sign in to persist to Firestore.`);
    }
  };

  const handleCopyBallotItem = (bill: LiveBallotItem) => {
    const ctx = buildBillAiContext({
      id: bill.id,
      title: bill.title,
      status: bill.officialStatus,
      summary: bill.summary,
      category: bill.category,
      impact: bill.impact,
    });
    if (ctx.copyText && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(ctx.copyText).catch(() => {});
      setCopiedBillId(bill.id);
      setTimeout(() => setCopiedBillId((prev) => (prev === bill.id ? null : prev)), 2000);
    }
  };

  const handleAddNote = (billId: string) => {
    const text = newNoteText[billId]?.trim();
    if (!text) return;

    const currentNotes = userNotes[billId] || [];
    const newNote = {
      note: text,
      author: user?.displayName || userNameInput || "Citizen Voter",
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    };

    const updatedNotes = {
      ...userNotes,
      [billId]: [newNote, ...currentNotes]
    };

    setUserNotes(updatedNotes);
    try {
      localStorage.setItem("capitoltrack_user_comments", JSON.stringify(updatedNotes));
    } catch {
      // Ignore storage quota errors
    }
    setNewNoteText(prev => ({ ...prev, [billId]: "" }));
  };

  const saveUserName = (name: string) => {
    setUserNameInput(name);
    try {
      localStorage.setItem("capitoltrack_user_citizen_name", name);
    } catch {
      // Ignore storage errors
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    ballotItems.forEach(item => set.add(item.category));
    return Array.from(set);
  }, [ballotItems]);

  const filteredBallots = useMemo(() => {
    if (filterCategory === "All") return ballotItems;
    return ballotItems.filter(item => item.category === filterCategory);
  }, [ballotItems, filterCategory]);

  // Real metrics derived strictly from live docket & authenticated user ballots
  const ballotsCastOnActiveDocket = ballotItems.filter(b => Boolean(userVotes[b.id])).length;
  const rollCallCount = ballotItems.filter(b => Boolean(b.rollCall)).length;

  const agreementMetrics = useMemo(() => {
    let compared = 0;
    let matched = 0;
    for (const item of ballotItems) {
      const myVote = userVotes[item.id];
      if (!myVote || !item.rollCall) continue;
      const congressMajority: "yea" | "nay" = item.rollCall.yeas >= item.rollCall.nays ? "yea" : "nay";
      compared += 1;
      if (myVote === congressMajority) matched += 1;
    }
    return {
      compared,
      matched,
      pct: compared > 0 ? Math.round((matched / compared) * 100) : null
    };
  }, [ballotItems, userVotes]);

  const followedRoster = useMemo(
    () => legislators.filter(l => followedLegislators.includes(l.id)),
    [legislators, followedLegislators]
  );

  return (
    <div className="space-y-6">
      {/* Broadsheet Editorial Header Block */}
      <section className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="sepia-stamp text-[10px]">★ CITIZENS&apos; BALLOT LEDGER ★</span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-stone-700 font-bold">
                {feedSourceNote}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] leading-tight">
              The Citizens&apos; Ballot &amp; Floor Tally Comparison
            </h2>
            <p className="text-xs sm:text-sm font-serif text-stone-700 leading-relaxed">
              Record your personal Yea or Nay position on live 119th Congress legislation and compare your ballot directly against official congressional floor tallies. Zero synthetic polling or simulated counts are used on this ledger.
            </p>
          </div>

          {/* Citizen Persistence Box */}
          <div className="bg-[#F5F2EA] p-4 border border-[#1A1A1A] space-y-2.5 shrink-0 w-full lg:w-80">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono font-bold text-[#1A1A1A] uppercase tracking-wider">
                Ballot Persistence Status
              </span>
              {user ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 border border-emerald-700">
                  <ShieldCheck className="h-3 w-3" /> Firestore Synced
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-700">
                  Local Only
                </span>
              )}
            </div>

            {user ? (
              <p className="text-[11px] font-serif text-stone-700">
                Signed in as <strong>{user.displayName || user.email}</strong>. Your Yea/Nay votes persist securely to your private Firestore ballot record.
              </p>
            ) : (
              <div className="space-y-2">
                <label htmlFor="citizen-alias-input" className="text-[10px] font-mono text-stone-700 block font-bold uppercase">
                  Local Note Alias:
                </label>
                <input
                  id="citizen-alias-input"
                  type="text"
                  value={userNameInput}
                  onChange={(e) => saveUserName(e.target.value)}
                  placeholder="e.g. Citizen Voter"
                  className="w-full bg-[#FBF9F5] border border-[#1A1A1A] px-2.5 py-1.5 text-xs text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 font-serif"
                />
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full py-1.5 px-3 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[10px] font-mono font-bold uppercase tracking-wider transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Sign In to Sync Ballots to Cloud
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Real KPI Ledger Strip (100% live-derived, zero simulated numbers) */}
      <section aria-label="Ballot ledger summary metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#FAF7F0] border border-[#1A1A1A] p-4 flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-stone-600 font-bold uppercase tracking-wider">
              Your Recorded Ballots
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-800" aria-hidden="true" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] tabular-nums">
            {ballotsCastOnActiveDocket}{" "}
            <span className="text-xs font-mono font-normal text-stone-600">/ {ballotItems.length} Active Bills</span>
          </div>
          <p className="text-[11px] font-serif text-stone-600">
            {user ? "Stored in your authenticated Firestore /votes collection." : "Saved in local browser storage until you sign in."}
          </p>
        </div>

        <div className="bg-[#FAF7F0] border border-[#1A1A1A] p-4 flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-stone-600 font-bold uppercase tracking-wider">
              Verified Roll-Call Tallies
            </span>
            <Landmark className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] tabular-nums">
            {rollCallCount}{" "}
            <span className="text-xs font-mono font-normal text-stone-600">Official Floor Counts</span>
          </div>
          <p className="text-[11px] font-serif text-stone-600">
            Actual Yea/Nay tallies sourced directly from Congress.gov &amp; GovTrack 119th Congress feeds.
          </p>
        </div>

        <div className="bg-[#FAF7F0] border border-[#1A1A1A] p-4 flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-stone-600 font-bold uppercase tracking-wider">
              Your Floor Majority Match
            </span>
            <Scale className="h-4 w-4 text-amber-800" aria-hidden="true" />
          </div>
          <div className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] tabular-nums">
            {agreementMetrics.pct !== null ? `${agreementMetrics.pct}%` : "—"}
            <span className="text-xs font-mono font-normal text-stone-600 ml-1.5">
              {agreementMetrics.compared > 0
                ? `(${agreementMetrics.matched}/${agreementMetrics.compared} roll calls)`
                : "Cast a ballot on a voted bill"}
            </span>
          </div>
          <p className="text-[11px] font-serif text-stone-600">
            Compares your Yea/Nay ballots directly against actual recorded House &amp; Senate majority outcomes.
          </p>
        </div>
      </section>

      {syncNotice && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-2.5 bg-[#F5F2EA] border border-[#1A1A1A] text-xs font-mono text-[#1A1A1A] flex items-center justify-between gap-3"
        >
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="text-[10px] uppercase font-bold underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Refresh Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#1A1A1A] pb-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter ballots by category">
          {categories.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              aria-pressed={filterCategory === cat}
              className={`px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                filterCategory === cat
                  ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                  : "bg-[#FAF7F0] text-stone-800 border-stone-400 hover:bg-stone-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadLiveBallotData}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF7F0] border border-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 text-xs font-mono font-bold uppercase tracking-wider text-[#1A1A1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Loading Docket..." : "Refresh Live Docket"}</span>
        </button>
      </div>

      {/* Loading State */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center p-12 sm:p-16 space-y-3 bg-[#FAF7F0] border border-[#1A1A1A]"
        >
          <Loader2 className="h-7 w-7 text-[#1A1A1A] animate-spin" />
          <p className="text-xs font-mono text-stone-700 text-center">
            Loading live 119th Congress accomplishments, floor vote alerts, and roll-call tallies...
          </p>
        </div>
      )}

      {/* Error State with Retry */}
      {!loading && error && ballotItems.length === 0 && (
        <div
          role="alert"
          className="p-6 bg-rose-50 border-2 border-rose-900 text-rose-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-800 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-headline font-bold text-sm">Unable to Hydrate Congressional Ballot</h3>
              <p className="text-xs font-serif text-rose-900 mt-1">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadLiveBallotData}
            className="px-4 py-2 bg-rose-900 text-white text-xs font-mono font-bold uppercase tracking-wider hover:bg-rose-800 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Retry Wire Sync
          </button>
        </div>
      )}

      {/* Empty Filter State */}
      {!loading && !error && filteredBallots.length === 0 && (
        <div className="p-10 text-center bg-[#FAF7F0] border border-[#1A1A1A] space-y-3">
          <Vote className="h-8 w-8 text-stone-500 mx-auto" />
          <h3 className="font-headline font-bold text-base text-[#1A1A1A]">
            No Bills Match This Category
          </h3>
          <p className="text-xs font-serif text-stone-600">
            Select &ldquo;All&rdquo; to inspect every live 119th Congress bill currently on the docket.
          </p>
          <button
            type="button"
            onClick={() => setFilterCategory("All")}
            className="px-4 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Show All Bills
          </button>
        </div>
      )}

      {/* Live Ballot Cards */}
      {!loading && filteredBallots.length > 0 && (
        <div className="space-y-6">
          {filteredBallots.map((bill) => {
            const myVote = userVotes[bill.id];
            const notesPool = userNotes[bill.id] || [];
            const rc = bill.rollCall;
            const totalFloorVotes = rc ? rc.yeas + rc.nays : 0;
            const floorYeaPct = totalFloorVotes > 0 ? Math.round((rc!.yeas / totalFloorVotes) * 100) : 0;
            const floorNayPct = totalFloorVotes > 0 ? 100 - floorYeaPct : 0;
            const isSaving = savingBillId === bill.id;

            return (
              <article
                key={bill.id}
                id={`ballot-${bill.id.replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase()}`}
                className="bg-[#FAF7F0] border-2 border-[#1A1A1A] shadow-sm overflow-hidden"
              >
                {/* Header Bar */}
                <div className="p-4 sm:p-5 border-b border-[#1A1A1A] bg-[#F5F2EA] flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {onSelectBill ? (
                        <button
                          type="button"
                          onClick={() => onSelectBill(bill.id)}
                          className="px-2.5 py-0.5 text-xs font-mono font-black bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          {bill.id}
                        </button>
                      ) : (
                        <span className="px-2.5 py-0.5 text-xs font-mono font-black bg-[#1A1A1A] text-[#FBF9F5]">
                          {bill.id}
                        </span>
                      )}
                      <span className="text-[10px] font-mono font-bold text-stone-800 bg-[#FAF7F0] border border-stone-500 px-2 py-0.5 uppercase">
                        {bill.category}
                      </span>
                      <span className="text-[10px] font-mono font-semibold text-stone-600 uppercase">
                        {bill.sourceLabel}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-headline font-black text-[#1A1A1A] leading-snug">
                      {onSelectBill ? (
                        <button
                          type="button"
                          onClick={() => onSelectBill(bill.id)}
                          className="text-left hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                        >
                          {bill.title}
                        </button>
                      ) : (
                        bill.title
                      )}
                    </h3>
                    <p className="text-xs sm:text-sm font-serif text-stone-800 leading-relaxed">
                      {bill.summary}
                    </p>
                    {bill.impact && (
                      <p className="text-xs font-serif text-stone-700 bg-[#FAF7F0] border border-stone-400 px-3 py-1.5 mt-2">
                        <strong className="font-mono uppercase text-[10px] tracking-wider mr-1.5 text-[#1A1A1A]">Impact:</strong>
                        {bill.impact}
                      </p>
                    )}

                    {/* Action Toolbar: Inspect, Copy Brief, Ask AI */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onSelectBill && (
                        <button
                          type="button"
                          onClick={() => onSelectBill(bill.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          <span>Full Briefing</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyBallotItem(bill)}
                        aria-label={`Copy brief for ${bill.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border border-stone-500 bg-[#FAF7F0] text-[#1A1A1A] hover:border-[#1A1A1A] hover:bg-stone-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap"
                      >
                        {copiedBillId === bill.id ? (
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
                      {onAskAi && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskAi(
                              buildBillAiContext({
                                id: bill.id,
                                title: bill.title,
                                status: bill.officialStatus,
                                summary: bill.summary,
                                category: bill.category,
                                impact: bill.impact,
                              })
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border border-[#1A1A1A] bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 whitespace-nowrap"
                        >
                          <MessageSquare className="h-3 w-3" aria-hidden="true" />
                          <span>Ask AI</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Official Status Box */}
                  <div className="bg-[#FAF7F0] p-3 border border-[#1A1A1A] text-left md:text-right shrink-0 md:max-w-xs space-y-1">
                    <div className="text-[9px] font-mono font-bold text-stone-600 uppercase tracking-wider">
                      Official 119th Congress Status
                    </div>
                    <div className="text-xs font-mono font-bold text-[#1A1A1A] leading-snug">
                      {bill.officialStatus}
                    </div>
                    {bill.date && (
                      <div className="text-[10px] font-mono text-stone-600 flex items-center md:justify-end gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" /> {bill.date}
                      </div>
                    )}
                    {bill.billUrl && (
                      <a
                        href={bill.billUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-amber-900 hover:underline pt-1"
                      >
                        <span>Congress.gov Record</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Ballot Casting + Official Congressional Roll Call + Followed Legislators */}
                <div className="p-4 sm:p-5 bg-[#FAF7F0] border-b border-stone-300 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Column 1: Citizen Ballot Action */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono font-bold text-stone-700 uppercase tracking-widest">
                        Cast Your Citizen Ballot
                      </span>
                      <span className="text-[10px] font-mono text-stone-600">
                        {user ? "Authenticated Firestore Ballot" : "Local Session Ballot"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isSaving}
                        aria-pressed={myVote === "yea"}
                        onClick={() => handleCastVote(bill.id, "yea")}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-3 font-mono font-bold text-xs border-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                          myVote === "yea"
                            ? "bg-emerald-800 text-[#FBF9F5] border-emerald-950"
                            : "bg-[#F5F2EA] text-[#1A1A1A] border-[#1A1A1A] hover:bg-emerald-50"
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>VOTE YEA</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        aria-pressed={myVote === "nay"}
                        onClick={() => handleCastVote(bill.id, "nay")}
                        className={`flex items-center justify-center gap-1.5 py-2.5 px-3 font-mono font-bold text-xs border-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                          myVote === "nay"
                            ? "bg-rose-800 text-[#FBF9F5] border-rose-950"
                            : "bg-[#F5F2EA] text-[#1A1A1A] border-[#1A1A1A] hover:bg-rose-50"
                        }`}
                      >
                        <XCircle className="h-4 w-4 shrink-0" />
                        <span>VOTE NAY</span>
                      </button>
                    </div>

                    {myVote ? (
                      <div className="p-2.5 bg-[#F5F2EA] border border-[#1A1A1A] text-[11px] font-mono text-[#1A1A1A] flex items-center gap-2">
                        <UserCheck className="h-4 w-4 text-emerald-800 shrink-0" />
                        <span>
                          Your recorded position: <strong className="uppercase">{myVote}</strong>
                          {rc && (
                            <span className="ml-1 text-stone-700">
                              ({(rc.yeas >= rc.nays ? "yea" : "nay") === myVote ? "Matches" : "Differs from"} floor majority)
                            </span>
                          )}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] font-serif italic text-stone-600">
                        Select Yea or Nay to record your citizen stance on this 119th Congress measure.
                      </p>
                    )}
                  </div>

                  {/* Column 2: Official Congressional Floor Tally (Real Data Only) */}
                  <div className="lg:col-span-4 bg-[#F5F2EA] p-4 border border-[#1A1A1A] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                        <Landmark className="h-3.5 w-3.5" />
                        Official Floor Tally
                      </span>
                      {rc && (
                        <span className="text-[10px] font-mono font-bold text-stone-700">
                          {rc.votedChamber} · RC #{rc.rollCallNum}
                        </span>
                      )}
                    </div>

                    {rc && totalFloorVotes > 0 ? (
                      <>
                        <div className="h-5 w-full bg-stone-200 border border-[#1A1A1A] overflow-hidden flex font-mono text-[10px] font-bold text-white">
                          <div
                            className="bg-emerald-800 h-full flex items-center justify-center transition-all duration-500"
                            style={{ width: `${floorYeaPct}%` }}
                          >
                            {floorYeaPct >= 20 && `${rc.yeas} YEA`}
                          </div>
                          <div
                            className="bg-rose-800 h-full flex items-center justify-center transition-all duration-500"
                            style={{ width: `${floorNayPct}%` }}
                          >
                            {floorNayPct >= 20 && `${rc.nays} NAY`}
                          </div>
                        </div>
                        <div className="flex justify-between text-[10px] font-mono font-bold text-stone-800 tabular-nums">
                          <span>YEA: {rc.yeas} ({floorYeaPct}%)</span>
                          <span>NAY: {rc.nays} ({floorNayPct}%)</span>
                        </div>
                        {rc.partyBreakdown && (
                          <p className="text-[11px] font-serif text-stone-700 leading-snug">
                            {rc.partyBreakdown}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-xs font-serif text-stone-700 leading-relaxed">
                        No completed chamber roll-call vote tally has been published yet for <strong>{bill.id}</strong>. Check the Votes &amp; Debates tab as floor action progresses.
                      </p>
                    )}
                  </div>

                  {/* Column 3: Followed Legislators Match (Real Recorded Votes / Alert Projections Only) */}
                  <div className="lg:col-span-3 space-y-2">
                    <span className="text-[10px] font-mono font-bold text-stone-700 uppercase tracking-wider block">
                      Followed Legislators
                    </span>

                    {followedRoster.length === 0 ? (
                      <p className="text-[11px] font-serif italic text-stone-600 bg-[#F5F2EA] p-3 border border-stone-400">
                        Follow your Senators or Representative in <strong>State Briefing</strong> or <strong>My Squad</strong> to see their recorded votes here.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {followedRoster.slice(0, 4).map(leg => {
                          const targetKey = normalizeBillKey(bill.id);
                          const recorded = leg.votingHistory?.find(
                            v => normalizeBillKey(v.billId) === targetKey
                          );
                          const predicted = !recorded
                            ? bill.alertPredictions?.find(
                                p =>
                                  p.legislatorId === leg.id ||
                                  p.legislatorName.toLowerCase().includes(leg.name.toLowerCase().split(" ").slice(-1)[0])
                              )
                            : undefined;

                          const stance = recorded?.vote || (predicted ? `${predicted.prediction} (Est.)` : null);
                          const stanceNormalized = recorded?.vote?.toLowerCase();
                          const isAligned = myVote && (stanceNormalized === "yea" || stanceNormalized === "nay")
                            ? myVote === stanceNormalized
                            : null;

                          return (
                            <div
                              key={leg.id}
                              className="flex items-center justify-between gap-2 text-xs bg-[#F5F2EA] p-2 border border-stone-400"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#1A1A1A] truncate block">
                                  {leg.name}
                                </span>
                                <span className="text-[10px] font-mono text-stone-600">
                                  {leg.party}-{leg.state}
                                </span>
                              </div>
                              <div className="text-right shrink-0">
                                {stance ? (
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span
                                      className={`px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                        stance.toLowerCase().startsWith("yea")
                                          ? "bg-emerald-100 text-emerald-900"
                                          : stance.toLowerCase().startsWith("nay")
                                            ? "bg-rose-100 text-rose-900"
                                            : "bg-stone-200 text-stone-800"
                                      }`}
                                    >
                                      {stance}
                                    </span>
                                    {isAligned !== null && (
                                      <span className={`text-[9px] font-mono font-bold ${isAligned ? "text-emerald-800" : "text-rose-800"}`}>
                                        {isAligned ? "Matches You" : "Differs"}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[10px] font-mono text-stone-500">
                                    No roll call
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Personal Civic Notes (Strictly User-Authored Local Notes) */}
                <div className="p-4 sm:p-5 bg-[#FBF9F5] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5" />
                      Your Personal Civic Notes ({notesPool.length})
                    </span>
                    <span className="text-[10px] font-mono text-stone-600">Stored locally in your browser</span>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAddNote(bill.id);
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <label htmlFor={`note-input-${bill.id}`} className="sr-only">
                      Add a personal note for {bill.id}
                    </label>
                    <input
                      id={`note-input-${bill.id}`}
                      type="text"
                      value={newNoteText[bill.id] || ""}
                      onChange={(e) => setNewNoteText(prev => ({ ...prev, [bill.id]: e.target.value }))}
                      placeholder={`Record your personal notes or constituent questions on ${bill.id}...`}
                      className="flex-1 bg-[#FAF7F0] border border-[#1A1A1A] px-3 py-2 text-xs text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 font-serif"
                    />
                    <button
                      type="submit"
                      className="bg-[#1A1A1A] hover:bg-stone-800 text-[#FBF9F5] font-mono font-bold text-xs uppercase tracking-wider px-4 py-2 transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      Save Note
                    </button>
                  </form>

                  {notesPool.length > 0 && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {notesPool.map((entry, idx) => (
                        <div key={idx} className="bg-[#F5F2EA] p-2.5 border border-stone-400 text-xs font-serif">
                          <div className="flex items-center justify-between mb-1 font-mono text-[10px] text-stone-600">
                            <span className="font-bold text-[#1A1A1A]">{entry.author}</span>
                            <span>{entry.date}</span>
                          </div>
                          <p className="text-stone-800">{entry.note}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
