import React from "react";
import {
  Landmark,
  Sparkles,
  FileText,
  BarChart3,
  HelpCircle,
  Activity,
  Vote,
  Map,
  MapPin,
  LogOut,
  LogIn,
  Users,
  Newspaper
} from "lucide-react";
import { useAuth } from "../AuthContext";

interface NavigationProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isLive: boolean;
  onOpenDiagnostics: () => void;
}

export default function Navigation({ activeTab, setActiveTab, isLive, onOpenDiagnostics }: NavigationProps) {
  const { user, signInWithGoogle, signOut } = useAuth();

  const tabs = [
    { id: "dashboard", label: "Front Page", shortLabel: "Front Page", icon: Newspaper },
    { id: "squad", label: "My Squad", shortLabel: "Squad", icon: Users },
    { id: "bills", label: "Bills & Summaries", shortLabel: "Bills", icon: FileText },
    { id: "state-briefing", label: "State Briefing", shortLabel: "State", icon: Map },
    { id: "consensus", label: "Citizens' Ballot", shortLabel: "Ballot", icon: Vote },
    { id: "votes", label: "Votes & Debates", shortLabel: "Votes", icon: BarChart3 },
    { id: "voter-info", label: "Voter Info", shortLabel: "Voter", icon: MapPin },
    { id: "chat", label: "Sentinel AI Analyst", shortLabel: "AI Analyst", icon: HelpCircle }
  ];

  const currentDateStr = new Date()
    .toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    })
    .toUpperCase();

  return (
    <header className="bg-[#FBF9F5] sticky top-0 z-40 select-none shadow-sm border-b-2 border-[#1A1A1A]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-2">
        {/* Top Utility Bar (Auth & Live Diagnostics) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono border-b border-stone-300 pb-2 mb-2 text-stone-700">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="font-bold text-[#1A1A1A] flex items-center gap-1 truncate">
              <Landmark className="h-3.5 w-3.5 text-stone-800 inline shrink-0" aria-hidden="true" />
              <span className="truncate">CAPITOL PRESS BUREAU</span>
            </span>
            <span className="hidden md:inline text-stone-400" aria-hidden="true">|</span>
            <span className="hidden md:inline font-semibold text-stone-600">{currentDateStr}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenDiagnostics}
              aria-label="Open API diagnostics and backup status"
              title="Click to verify API keys and system diagnostics"
              className="flex items-center space-x-1.5 bg-[#FAF7F0] hover:bg-stone-200 px-2 sm:px-2.5 py-1 border border-stone-500 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <span className="text-[9px] font-mono font-bold text-stone-900 uppercase tracking-widest flex items-center gap-1">
                {isLive ? (
                  <>
                    <Sparkles className="h-3 w-3 text-emerald-800 inline" aria-hidden="true" />
                    <span>Grounded Wire</span>
                  </>
                ) : (
                  <>
                    <Activity className="h-3 w-3 text-stone-800 inline" aria-hidden="true" />
                    <span>Press Archive</span>
                  </>
                )}
              </span>
            </button>

            <div className="flex items-center">
              {user ? (
                <button
                  type="button"
                  onClick={signOut}
                  aria-label="Sign out of Citizen account"
                  className="flex items-center space-x-1.5 px-2 sm:px-2.5 py-1 border border-stone-500 hover:bg-stone-200 transition-colors cursor-pointer text-stone-900 font-mono text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  {user.photoURL && (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="w-4 h-4 rounded-full border border-stone-500"
                    />
                  )}
                  <span className="font-bold uppercase tracking-wider hidden sm:block">Sign Out</span>
                  <LogOut className="w-3 h-3 sm:hidden" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="flex items-center space-x-1.5 px-2 sm:px-2.5 py-1 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer font-mono text-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  <LogIn className="w-3 h-3" aria-hidden="true" />
                  <span className="font-bold uppercase tracking-wider">Citizen Login</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Broadsheet Masthead Header Bar */}
        <div className="py-2.5 sm:py-3 text-center border-y-4 border-double border-[#1A1A1A] bg-[#FBF9F5] my-1">
          <div className="flex flex-col sm:flex-row items-center justify-between text-[9px] sm:text-[10px] font-mono font-bold text-stone-700 uppercase tracking-widest px-2 mb-1 border-b border-stone-300/60 pb-1 gap-0.5">
            <span>EST. 2026 • NON-PARTISAN LEGISLATIVE PRESS</span>
            <span className="font-extrabold text-[#1A1A1A]">VOL. CXIX • WASHINGTON, D.C.</span>
            <span className="hidden sm:inline">PRICE: FREE PUBLIC SERVICE</span>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            aria-label="Return to Front Page"
            className="cursor-pointer group inline-block my-1.5 bg-transparent border-0 p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            <h1 className="font-masthead font-black text-2xl sm:text-5xl md:text-6xl tracking-wider text-[#1A1A1A] uppercase leading-tight hover:text-stone-800 transition-colors">
              The Citizens Sentinel
            </h1>
          </button>

          <div className="mt-0.5">
            <p className="font-serif italic text-[11px] sm:text-sm font-semibold text-stone-800 tracking-wide">
              &ldquo;The Non-Partisan Watchdog for the 119th Congress&rdquo;
            </p>
          </div>
        </div>

        {/* Desktop Section Navigation Tabs */}
        <nav
          aria-label="Primary legislative sections"
          className="hidden lg:block pt-2 border-t border-stone-300"
        >
          <div
            role="tablist"
            aria-label="Primary sections"
            className="flex items-center justify-between overflow-x-auto scrollbar-none text-[11px] xl:text-xs font-mono font-bold uppercase tracking-wider gap-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`nav-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center px-2.5 xl:px-3 py-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                    isActive
                      ? "bg-[#1A1A1A] text-[#FBF9F5] shadow-xs"
                      : "text-stone-800 hover:bg-stone-200/80 hover:text-[#1A1A1A]"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`mr-1.5 h-3.5 w-3.5 ${isActive ? "text-[#FBF9F5]" : "text-stone-700"}`}
                  />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Mobile / Tablet Navigation Bar */}
        <nav
          aria-label="Mobile legislative sections"
          className="block lg:hidden pt-1.5 mt-1 border-t border-stone-300"
        >
          <div
            role="tablist"
            aria-label="Mobile sections"
            className="flex overflow-x-auto pb-1 -mx-3 px-3 sm:-mx-6 sm:px-6 scrollbar-none gap-1.5"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`nav-tab-mobile-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 flex items-center px-2.5 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                    isActive
                      ? "bg-[#1A1A1A] text-[#FBF9F5]"
                      : "bg-[#FAF7F0] text-stone-800 border border-stone-300 hover:bg-stone-200"
                  }`}
                >
                  <Icon className="h-3 w-3 mr-1" aria-hidden="true" />
                  {tab.shortLabel}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </header>
  );
}
