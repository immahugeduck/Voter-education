import React from "react";
import { RefreshCw, AlertTriangle, Flame, CalendarDays, Database } from "lucide-react";
import { DailyBrief } from "../../types";

interface DailyBriefHeroProps {
  dailyBrief: DailyBrief | null;
  loading: boolean;
  error: string | null;
  sourceLabel: string;
  onRetry: () => void;
}

export default function DailyBriefHero({
  dailyBrief,
  loading,
  error,
  sourceLabel,
  onRetry,
}: DailyBriefHeroProps) {
  const heat = Math.max(0, Math.min(100, dailyBrief?.mediaHeat ?? 0));
  const heatLevel = heat >= 75 ? "High Floor Activity" : heat >= 45 ? "Active Session" : "Routine Docket";

  return (
    <section
      aria-labelledby="daily-brief-heading"
      className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-6 shadow-xs space-y-5"
    >
      {/* Top Edition Kicker & Source Metadata */}
      <div className="border-b-4 border-double border-[#1A1A1A] pb-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-700">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-[#1A1A1A]">
              Congress Today · Front Page Lead
            </span>
            {dailyBrief?.date && (
              <>
                <span aria-hidden="true">·</span>
                <span>{dailyBrief.date}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-stone-700">
              <Database className="h-3.5 w-3.5 text-stone-700" aria-hidden="true" />
              <span>Source: {sourceLabel}</span>
            </span>
            <button
              type="button"
              onClick={onRetry}
              disabled={loading}
              aria-label="Refresh daily brief"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <h2
          id="daily-brief-heading"
          className="text-xl sm:text-3xl font-headline font-black text-[#1A1A1A] leading-tight text-balance"
        >
          {dailyBrief?.headline || "119th Congress Daily Executive Briefing"}
        </h2>

        {/* Media Heat Gauge */}
        {dailyBrief && !loading && (
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#1A1A1A] shrink-0">
              <Flame className="h-4 w-4 text-amber-800" aria-hidden="true" />
              <span>Capitol Activity Gauge:</span>
              <span className="tabular-nums">{heat}/100</span>
              <span className="font-normal text-stone-700">({heatLevel})</span>
            </div>
            <div
              role="progressbar"
              aria-label="Capitol media and floor activity gauge"
              aria-valuenow={heat}
              aria-valuemin={0}
              aria-valuemax={100}
              className="flex-1 h-2.5 bg-stone-200 border border-[#1A1A1A] overflow-hidden min-w-[120px]"
            >
              <div
                className="h-full bg-[#1A1A1A] transition-all duration-300"
                style={{ width: `${heat}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Loading / Error / Content */}
      {loading && !dailyBrief ? (
        <div
          role="status"
          aria-live="polite"
          className="py-12 text-center text-stone-700 flex flex-col items-center justify-center space-y-3"
        >
          <RefreshCw className="h-7 w-7 text-[#1A1A1A] animate-spin" aria-hidden="true" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider">
            Press Bureau compiling today&rsquo;s executive brief...
          </span>
        </div>
      ) : error && !dailyBrief ? (
        <div
          role="alert"
          className="p-4 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
            <div>
              <h3 className="font-headline font-bold text-sm">Daily Brief Unavailable</h3>
              <p className="text-xs font-serif mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider hover:bg-rose-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : dailyBrief ? (
        <div className="space-y-5 font-serif text-sm text-[#1A1A1A]">
          {error && (
            <div
              role="status"
              className="p-2.5 bg-amber-50 border border-amber-800 text-xs font-mono text-amber-950 flex items-center justify-between gap-2"
            >
              <span>Showing cached briefing ({error})</span>
              <button
                type="button"
                onClick={onRetry}
                className="underline font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                Retry
              </button>
            </div>
          )}

          {/* Lead Paragraph with Broadsheet Drop Cap */}
          <p className="drop-cap-lead text-stone-800 text-sm sm:text-base leading-relaxed font-serif">
            {dailyBrief.summary}
          </p>

          {/* Key Takeaways */}
          {Array.isArray(dailyBrief.keyTakeaways) && dailyBrief.keyTakeaways.length > 0 && (
            <div className="p-4 bg-[#F5F2EA] border border-[#1A1A1A] space-y-2.5">
              <h3 className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider">
                Executive Takeaways
              </h3>
              <ol className="space-y-2">
                {dailyBrief.keyTakeaways.map((takeaway, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm font-serif text-stone-900 leading-relaxed">
                    <span className="font-mono font-bold text-[#1A1A1A] shrink-0 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span>{takeaway}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Scheduled Floor Agenda */}
          {Array.isArray(dailyBrief.scheduledItems) && dailyBrief.scheduledItems.length > 0 && (
            <div className="pt-3 border-t border-stone-300 space-y-3">
              <h3 className="text-xs font-mono font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Scheduled Floor Activity &amp; Hearings</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {dailyBrief.scheduledItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#F5F2EA] border border-stone-400 flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-stone-700">
                        <span className="font-bold uppercase text-[#1A1A1A]">{item.chamber}</span>
                        <span>{item.time}</span>
                      </div>
                      <p className="text-xs font-headline font-bold text-[#1A1A1A] leading-snug">
                        {item.topic}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-stone-300 text-[11px] font-mono text-stone-700">
                      Status: <strong className="text-[#1A1A1A]">{item.status}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="py-8 text-center text-xs font-mono text-stone-600">
          No daily executive briefing is currently published.
        </div>
      )}
    </section>
  );
}
