import React, { useState, useEffect } from "react";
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
import { Accomplishment, LegislativeSession, RollCallVote } from "./types";
import { Landmark, ArrowUpRight } from "lucide-react";
import { getFirebaseBaseline, saveFirebaseBaseline } from "./services/firebaseBackupService";

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);

  // Core Legislative Data States
  const [accomplishments, setAccomplishments] = useState<Accomplishment[]>([]);
  const [sessions, setSessions] = useState<LegislativeSession[]>([]);
  const [votes, setVotes] = useState<RollCallVote[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [followedLegislators, setFollowedLegislators] = useState<string[]>([]);
  
  // Status check for live grounded intelligence (GEMINI_API_KEY check)
  const [isLive, setIsLive] = useState<boolean>(true);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [selectedLocalState, setSelectedLocalState] = useState<string>(() => {
    return localStorage.getItem("capitol_user_local_state") || "NY";
  });

  const handleStateChange = (stateCode: string) => {
    setSelectedLocalState(stateCode);
    localStorage.setItem("capitol_user_local_state", stateCode);
  };

  // Refresh status triggers
  const [loadingAccomplishments, setLoadingAccomplishments] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingVotes, setLoadingVotes] = useState(false);

  // Initialize data on load
  useEffect(() => {
    // Read watchlist from client storage to guarantee citizen tracking state
    const saved = localStorage.getItem("capitol_watchlist");
    if (saved) {
      try {
        setWatchlist(JSON.parse(saved));
      } catch (e) {
        console.error("Cache parsing mismatch:", e);
      }
    }

    // Read followed legislators roster list
    const savedFollows = localStorage.getItem("capitol_followed_legislators");
    if (savedFollows) {
      try {
        setFollowedLegislators(JSON.parse(savedFollows));
      } catch (e) {
        console.error("Follow parameters mismatch:", e);
      }
    }

    // Attempt automatic geolocation on startup if user hasn't selected one previously
    const hasStoredState = localStorage.getItem("capitol_user_local_state");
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
              const code = data.state.toUpperCase();
              if (code && code.length === 2) {
                handleStateChange(code);
                console.log("Automatically set home state based on geolocation:", code);
              }
            }
          } catch (err) {
            console.warn("Reverse geocoding notice:", err);
          }
        },
        (err) => {
          console.warn("Geolocation prompt declined or unavailable:", err?.message || err);
        },
        { timeout: 5000, maximumAge: 3600000 }
      );
    }

    loadAccomplishments();
    loadSessions();
    loadVotes();
  }, []);

  // Save watchlist on change
  const toggleWatchlist = (id: string) => {
    let updated: string[];
    if (watchlist.includes(id)) {
      updated = watchlist.filter(item => item !== id);
    } else {
      updated = [...watchlist, id];
    }
    setWatchlist(updated);
    localStorage.setItem("capitol_watchlist", JSON.stringify(updated));
  };

  // Toggle following a legislative star roster team
  const toggleFollowLegislator = (id: string) => {
    let updated: string[];
    if (followedLegislators.includes(id)) {
      updated = followedLegislators.filter(item => item !== id);
    } else {
      updated = [...followedLegislators, id];
    }
    setFollowedLegislators(updated);
    localStorage.setItem("capitol_followed_legislators", JSON.stringify(updated));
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
      // If server response is empty or failed, fetch most recently pulled baseline from Firestore/localStorage
      const fbBaseline = await getFirebaseBaseline<Accomplishment>("accomplishments");
      if (fbBaseline && fbBaseline.length > 0) {
        setAccomplishments(fbBaseline);
        setIsLive(true);
      }
    } catch (err) {
      console.warn("Accomplishments load notice, checking most recently pulled baseline:", err);
      const fbBaseline = await getFirebaseBaseline<Accomplishment>("accomplishments");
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
    } catch (err) {
      console.warn("Sessions load notice, checking most recently pulled baseline:", err);
      const fbBaseline = await getFirebaseBaseline<LegislativeSession>("sessions");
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
    } catch (err) {
      console.warn("Votes load notice, checking most recently pulled baseline:", err);
      const fbBaseline = await getFirebaseBaseline<RollCallVote>("votes");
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
          />
        );
      case "bills":
        return <PlainLanguageDirectory onSelectBill={setSelectedBillId} />;
      case "state-briefing":
        return (
          <StateBriefing
            followedLegislators={followedLegislators}
            toggleFollowLegislator={toggleFollowLegislator}
            selectedLocalState={selectedLocalState}
            onStateChange={handleStateChange}
          />
        );
      case "consensus":
        return <CitizensConsensus followedLegislators={followedLegislators} />;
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
          />
        );
      case "chat":
        return <StandaloneChat />;
      case "voter-info":
        return (
          <VoterInformation
            selectedLocalState={selectedLocalState}
            onStateChange={handleStateChange}
          />
        );
      default:
        return (
          <div className="text-center py-20 text-stone-400">
            View under construction. Use Navigation.
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6] font-serif text-stone-900 overflow-x-hidden antialiased select-text">
      {/* 1. Header Navigation Component */}
      <Navigation 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        isLive={isLive} 
        onOpenDiagnostics={() => setShowDiagnostics(true)} 
      />

      {/* 2. Primary Layout Framework (Professional Polish Theme alignment) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20">
        
        {/* Dynamic Inner View Panel */}
        <div className="animate-fade-in" id="primary-view-container">
          {renderActiveView()}
        </div>
      </main>

      {/* 3. Footer */}
      <footer className="bg-[#1A1A1A] border-t-2 border-[#1A1A1A] shrink-0 py-6 text-stone-400 mt-auto font-serif">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-xs gap-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-stone-800 text-amber-400 border border-stone-700">
              <Landmark className="h-4 w-4" />
            </div>
            <div>
              <span className="font-masthead font-bold text-stone-200 text-sm tracking-wide">The Citizens Sentinel</span>
              <p className="text-[11px] text-stone-400 font-serif italic">The Non-Partisan Watchdog for the 119th Congress</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4 text-xs font-mono text-stone-400">
            <span>Non-Partisan Public Service</span>
            <span aria-hidden="true">·</span>
            <a href="https://www.congress.gov" target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-white transition-colors">
              Official Congress.gov <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* 4. Overlay detail analysis (Plain translation dialog + policy assistant) */}
      {selectedBillId && (
        <BillDetailModal
          billId={selectedBillId}
          onClose={() => setSelectedBillId(null)}
        />
      )}

      {/* 5. API Key Verification & System Diagnostics Dialog */}
      {showDiagnostics && (
        <ApiDiagnosticsModal
          onClose={() => setShowDiagnostics(false)}
        />
      )}
    </div>
  );
}
