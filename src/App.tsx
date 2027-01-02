import React, { useState, useEffect, useRef, useCallback } from "react";
import Navigation from "./components/Navigation";
import Dashboard from "./components/Dashboard";
import PlainLanguageDirectory from "./components/PlainLanguageDirectory";
import RollCallVotesView from "./components/RollCallVotesView";
import StandaloneChat from "./components/StandaloneChat";
import BillDetailModal from "./components/BillDetailModal";
import StateBriefing from "./components/StateBriefing";
import CitizensConsensus from "./components/CitizensConsensus";
import VoterInformation from "./components/VoterInformation";
import ApiDiagnosticsModal from "./components/ApiDiagnosticsModal";
import MySquadDashboard from "./components/MySquadDashboard";
import {
  Accomplishment,
  AiInquiryContext,
  LegislativeSession,
  RollCallVote,
} from "./types";
import { Landmark, ArrowUpRight } from "lucide-react";
import { getFirebaseBaseline, saveFirebaseBaseline } from "./services/firebaseBackupService";
import { useAuth } from "./AuthContext";

const FOLLOWED_STORAGE_KEY = "capitol_followed_legislators";

const WATCHLIST_STORAGE_KEY = "capitol_watchlist";

function readLocalBoundedList(key: string): string[] {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 100)
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const {
    user,
    userProfile,
    updateFollowedLegislators,
    updateWatchlist,
    updateLocation,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [aiContext, setAiContext] = useState<AiInquiryContext | null>(null);

  // Core Legislative Data States
  const [accomplishments, setAccomplishments] = useState<Accomplishment[]>([]);
  const [sessions, setSessions] = useState<LegislativeSession[]>([]);
  const [votes, setVotes] = useState<RollCallVote[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>(() =>
    readLocalBoundedList(WATCHLIST_STORAGE_KEY)
  );
  const [followedLegislators, setFollowedLegislators] = useState<string[]>(() =>
    readLocalBoundedList(FOLLOWED_STORAGE_KEY)
  );

  // Status & Diagnostics
  const [isLive, setIsLive] = useState<boolean>(true);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [selectedLocalState, setSelectedLocalState] = useState<string>(() => {
    try {
      return localStorage.getItem("capitol_user_local_state") || "NY";
    } catch {
      return "NY";
    }
  });

  const syncedUidRef = useRef<string | null>(null);

  const handleStateChange = (stateCode: string) => {
    const normalized = stateCode.toUpperCase().slice(0, 10);
    setSelectedLocalState(normalized);
    try {
      localStorage.setItem("capitol_user_local_state", normalized);
    } catch {
      // Ignore storage errors
    }
    if (user) {
      updateLocation(normalized, userProfile?.address || "");
    }
  };

  // Unified 1-click AI handoff from any view/modal into the single Sentinel AI tab
  const handleAskAi = useCallback((ctx: AiInquiryContext) => {
    setAiContext(ctx);
    setSelectedBillId(null);
    setActiveTab("chat");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Sync followedLegislators, watchlist, and state preference with Firestore when signed in
  useEffect(() => {
    if (!user) {
      syncedUidRef.current = null;
      return;
    }
    if (!userProfile || userProfile.uid !== user.uid) return;
    if (syncedUidRef.current === user.uid) return;

    syncedUidRef.current = user.uid;

    // 1. Followed Legislators
    const cloudFollows = Array.isArray(userProfile.followedLegislators)
      ? userProfile.followedLegislators.filter((id) => typeof id === "string" && id.trim().length > 0)
      : [];
    const localFollows = readLocalBoundedList(FOLLOWED_STORAGE_KEY);

    if (cloudFollows.length > 0) {
      const merged = Array.from(new Set([...cloudFollows, ...localFollows])).slice(0, 100);
      setFollowedLegislators(merged);
      try {
        localStorage.setItem(FOLLOWED_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Ignore storage errors
      }
      if (merged.length !== cloudFollows.length) {
        updateFollowedLegislators(merged);
      }
    } else if (localFollows.length > 0) {
      setFollowedLegislators(localFollows);
      updateFollowedLegislators(localFollows);
    }

    // 2. Watchlist
    const cloudWatchlist = Array.isArray(userProfile.watchlist)
      ? userProfile.watchlist.filter((id) => typeof id === "string" && id.trim().length > 0)
      : [];
    const localWatchlist = readLocalBoundedList(WATCHLIST_STORAGE_KEY);

    if (cloudWatchlist.length > 0) {
      const mergedWatch = Array.from(new Set([...cloudWatchlist, ...localWatchlist])).slice(0, 100);
      setWatchlist(mergedWatch);
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(mergedWatch));
      } catch {
        // Ignore storage errors
      }
      if (mergedWatch.length !== cloudWatchlist.length) {
        updateWatchlist(mergedWatch);
      }
    } else if (localWatchlist.length > 0) {
      setWatchlist(localWatchlist);
      updateWatchlist(localWatchlist);
    }

    // 3. Preferred State
    if (userProfile.state && userProfile.state.trim().length === 2) {
      const cloudState = userProfile.state.trim().toUpperCase();
      setSelectedLocalState(cloudState);
      try {
        localStorage.setItem("capitol_user_local_state", cloudState);
      } catch {
        // Ignore storage errors
      }
    }
  }, [user, userProfile, updateFollowedLegislators, updateWatchlist]);

  // Refresh status triggers
  const [loadingAccomplishments, setLoadingAccomplishments] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingVotes, setLoadingVotes] = useState(false);

  // Initialize data on load
  useEffect(() => {

    const hasStoredState = (() => {
      try {
        return localStorage.getItem("capitol_user_local_state");
      } catch {
        return null;
      }
    })();

    if (!hasStoredState && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const response = await fetch(
              `/api/civic/reverse-geocode?lat=${latitude}&lon=${longitude}`
            );
            if (!response.ok) return;
            const data = await response.json();
            if (data && data.state) {
              const code = String(data.state).toUpperCase();
              if (code.length === 2) handleStateChange(code);
            }
          } catch {
            // Geolocation reverse-lookup optional
          }
        },
        () => {
          // User declined geolocation
        },
        { timeout: 5000, maximumAge: 3600000 }
      );
    }

    loadAccomplishments();
    loadSessions();
    loadVotes();
  }, []);

  // Save watchlist on change (syncs to Firestore when signed in)
  const toggleWatchlist = (id: string) => {
    setWatchlist((prev) => {
      const updated = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : Array.from(new Set([...prev, id])).slice(0, 100);
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      if (user) {
        updateWatchlist(updated);
      }
      return updated;
    });
  };

  // Toggle following a legislator — syncs to Firestore when signed in, always caches locally
  const toggleFollowLegislator = (id: string) => {
    setFollowedLegislators((prev) => {
      const updated = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : Array.from(new Set([...prev, id])).slice(0, 100);
      try {
        localStorage.setItem(FOLLOWED_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
      if (user) {
        updateFollowedLegislators(updated);
      }
      return updated;
    });
  };

  async function loadAccomplishments() {
    try {
      setLoadingAccomplishments(true);
      const resp = await fetch("/api/legislation/accomplishments");
      if (resp.ok) {
        const resJson = await resp.json();
        const isStaticFallback = resJson?.source === "cache" || resJson?.source === "fallback";
        if (isStaticFallback) {
          const fbBaseline = await getFirebaseBaseline<Accomplishment>("accomplishments");
          if (fbBaseline && fbBaseline.length > 0) {
            setAccomplishments(fbBaseline);
            setIsLive(true);
            return;
          }
        }
        if (resJson && resJson.data && resJson.data.length > 0) {
          setAccomplishments(resJson.data);
          setIsLive(true);
          saveFirebaseBaseline("accomplishments", resJson.data, resJson.source || "client_sync");
          return;
        }
      }
      const fbBaseline = await getFirebaseBaseline<Accomplishment>("accomplishments");
      if (fbBaseline && fbBaseline.length > 0) {
        setAccomplishments(fbBaseline);
        setIsLive(true);
      }
    } catch {
      const fbBaseline = await getFirebaseBaseline<Accomplishment>("accomplishments").catch(() => null);
      if (fbBaseline && fbBaseline.length > 0) {
        setAccomplishments(fbBaseline);
        setIsLive(true);
      }
    } finally {
      setLoadingAccomplishments(false);
    }
  }

  async function loadSessions() {
    try {
      setLoadingSessions(true);
      const resp = await fetch("/api/legislation/sessions");
      if (resp.ok) {
        const resJson = await resp.json();
        const isStaticFallback = resJson?.source === "cache" || resJson?.source === "fallback";
        if (isStaticFallback) {
          const fbBaseline = await getFirebaseBaseline<LegislativeSession>("sessions");
          if (fbBaseline && fbBaseline.length > 0) {
            setSessions(fbBaseline);
            return;
          }
        }
        if (resJson && resJson.data && resJson.data.length > 0) {
          setSessions(resJson.data);
          saveFirebaseBaseline("sessions", resJson.data, resJson.source || "client_sync");
          return;
        }
      }
      const fbBaseline = await getFirebaseBaseline<LegislativeSession>("sessions");
      if (fbBaseline && fbBaseline.length > 0) {
        setSessions(fbBaseline);
      }
    } catch {
      const fbBaseline = await getFirebaseBaseline<LegislativeSession>("sessions").catch(() => null);
      if (fbBaseline && fbBaseline.length > 0) {
        setSessions(fbBaseline);
      }
    } finally {
      setLoadingSessions(false);
    }
  }

  async function loadVotes() {
    try {
      setLoadingVotes(true);
      const resp = await fetch("/api/legislation/votes");
      if (resp.ok) {
        const resJson = await resp.json();
        const isStaticFallback = resJson?.source === "cache" || resJson?.source === "fallback";
        if (isStaticFallback) {
          const fbBaseline = await getFirebaseBaseline<RollCallVote>("votes");
          if (fbBaseline && fbBaseline.length > 0) {
            setVotes(fbBaseline);
            return;
          }
        }
        if (resJson && resJson.data && resJson.data.length > 0) {
          setVotes(resJson.data);
          saveFirebaseBaseline("votes", resJson.data, resJson.source || "client_sync");
          return;
        }
      }
      const fbBaseline = await getFirebaseBaseline<RollCallVote>("votes");
      if (fbBaseline && fbBaseline.length > 0) {
        setVotes(fbBaseline);
      }
    } catch {
      const fbBaseline = await getFirebaseBaseline<RollCallVote>("votes").catch(() => null);
      if (fbBaseline && fbBaseline.length > 0) {
        setVotes(fbBaseline);
      }
    } finally {
      setLoadingVotes(false);
    }
  }

  const renderActiveView = () => {
    switch (activeTab) {
      case "squad":
        return (
          <MySquadDashboard
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            onSelectBill={setSelectedBillId}
            onAskAi={handleAskAi}
            onNavigateToTab={setActiveTab}
          />
        );
      case "dashboard":
        return (
          <Dashboard
            accomplishments={accomplishments}
            onSelectBill={setSelectedBillId}
            onRefresh={loadAccomplishments}
            isLoading={loadingAccomplishments}
            watchlist={watchlist}
            toggleWatchlist={toggleWatchlist}
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            selectedLocalState={selectedLocalState}
            onNavigateToTab={setActiveTab}
            onStateChange={handleStateChange}
            sessions={sessions}
            votes={votes}
            onAskAi={handleAskAi}
          />
        );
      case "bills":
        return (
          <PlainLanguageDirectory
            onSelectBill={setSelectedBillId}
            onAskAi={handleAskAi}
          />
        );
      case "state-briefing":
        return (
          <StateBriefing
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            selectedLocalState={selectedLocalState}
            onStateChange={handleStateChange}
            onAskAi={handleAskAi}
            onSelectBill={setSelectedBillId}
          />
        );
      case "consensus":
        return (
          <CitizensConsensus
            followedLegislators={followedLegislators}
            onSelectBill={setSelectedBillId}
            onAskAi={handleAskAi}
          />
        );
      case "alerts":
      case "sessions":
      case "votes":
        return (
          <RollCallVotesView
            votes={votes}
            onRefreshVotes={loadVotes}
            isLoadingVotes={loadingVotes}
            sessions={sessions}
            onRefreshSessions={loadSessions}
            isLoadingSessions={loadingSessions}
            defaultSubTab={
              activeTab === "sessions"
                ? "upcoming-debates"
                : activeTab === "alerts"
                ? "upcoming-votes"
                : "completed-votes"
            }
            onAskAi={handleAskAi}
            onSelectBill={setSelectedBillId}
          />
        );
      case "chat":
        return (
          <StandaloneChat
            initialContext={aiContext}
            onClearContext={() => setAiContext(null)}
          />
        );
      case "voter-info":
        return (
          <VoterInformation
            selectedLocalState={selectedLocalState}
            onStateChange={handleStateChange}
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            onAskAi={handleAskAi}
          />
        );
      default:
        return (
          <div className="text-center py-20 text-stone-600 font-mono text-xs">
            Select a section from the broadsheet navigation bar above.
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6] font-serif text-stone-900 overflow-x-hidden antialiased select-text">
      <Navigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isLive={isLive}
        onOpenDiagnostics={() => setShowDiagnostics(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20">
        <div className="animate-fade-in" id="primary-view-container">
          {renderActiveView()}
        </div>
      </main>

      <footer className="bg-[#1A1A1A] border-t-2 border-[#1A1A1A] shrink-0 py-6 text-stone-400 mt-auto font-serif">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-xs gap-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-stone-800 text-amber-400 border border-stone-700">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <span className="font-masthead font-bold text-stone-200 text-sm tracking-wide">
                The Citizens Sentinel
              </span>
              <p className="text-[11px] text-stone-400 font-serif italic">
                The Non-Partisan Watchdog for the 119th Congress
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono text-stone-400">
            <span>Non-Partisan Public Service</span>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.congress.gov"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 hover:text-white transition-colors"
            >
              Official Congress.gov <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>

      {selectedBillId && (
        <BillDetailModal
          billId={selectedBillId}
          onClose={() => setSelectedBillId(null)}
          onAskAi={handleAskAi}
        />
      )}

      {showDiagnostics && (
        <ApiDiagnosticsModal onClose={() => setShowDiagnostics(false)} />
      )}
    </div>
  );
}
