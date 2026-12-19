import React, { useState } from "react";
import { Star, RefreshCw, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { KeyIssue } from "../../types";

interface KeyIssuesPanelProps {
  keyIssues: KeyIssue[];
  loading: boolean;
  error: string | null;
  followedIssues: string[];
  onToggleFollowIssue: (issueId: string) => void;
  onRetry: () => void;
}

export default function KeyIssuesPanel({
  keyIssues,
  loading,
  error,
  followedIssues,
  onToggleFollowIssue,
  onRetry,
}: KeyIssuesPanelProps) {
  const [expandedIssueIds, setExpandedIssueIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIssueIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-labelledby="key-issues-heading"
      className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 shadow-xs space-y-4"
    >
      <div className="border-b-2 border-[#1A1A1A] pb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-stone-600">
            119th Congress Policy Desk
          </p>
          <h3
            id="key-issues-heading"
            className="text-base font-headline font-black text-[#1A1A1A] mt-0.5"
          >
            Key Legislative Issues &amp; Viewpoints
          </h3>
          <p className="text-xs font-serif text-stone-700 mt-1 leading-snug">
            Active bipartisan consensus scores and side-by-side arguments for major policy tracks.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          aria-label="Refresh key legislative issues"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold uppercase tracking-wider border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Sync</span>
        </button>
      </div>

      {loading && keyIssues.length === 0 ? (
        <div role="status" aria-live="polite" className="py-10 text-center space-y-2 text-stone-700">
          <RefreshCw className="h-6 w-6 animate-spin mx-auto text-[#1A1A1A]" aria-hidden="true" />
          <p className="font-mono text-xs uppercase tracking-wider">Compiling key issue briefs...</p>
        </div>
      ) : error && keyIssues.length === 0 ? (
        <div role="alert" className="p-4 bg-rose-50 border-2 border-rose-900 space-y-3 text-rose-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
            <div className="text-xs">
              <p className="font-bold">Unable to load key issues</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 bg-rose-900 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            Retry
          </button>
        </div>
      ) : keyIssues.length === 0 ? (
        <div className="py-8 text-center text-xs font-mono text-stone-600">
          No active key legislative issues returned.
        </div>
      ) : (
        <div className="space-y-3.5">
          {keyIssues.map((issue) => {
            const isFollowed = followedIssues.includes(issue.id);
            const showViewpoints = isFollowed || Boolean(expandedIssueIds[issue.id]);
            const consensus = Math.max(0, Math.min(100, issue.consensus ?? 0));

            return (
              <article
                key={issue.id}
                className={`p-3.5 border transition-colors space-y-2.5 font-serif ${
                  isFollowed
                    ? "bg-[#F5F2EA] border-2 border-[#1A1A1A]"
                    : "bg-[#FBF9F5] border border-stone-400"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-stone-700">
                      <span className="font-bold uppercase text-[#1A1A1A]">{issue.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{issue.status}</span>
                    </div>
                    <h4 className="text-sm font-headline font-bold text-[#1A1A1A] mt-1 leading-snug">
                      {issue.title}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFollowIssue(issue.id)}
                    aria-pressed={isFollowed}
                    aria-label={isFollowed ? `Unfollow ${issue.title}` : `Follow ${issue.title}`}
                    className={`p-1.5 border transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                      isFollowed
                        ? "bg-[#1A1A1A] text-amber-400 border-[#1A1A1A]"
                        : "bg-[#FAF7F0] border-stone-400 text-stone-700 hover:border-[#1A1A1A]"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${isFollowed ? "fill-amber-400" : ""}`} aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs text-stone-800 leading-relaxed">{issue.description}</p>

                {issue.latestMovement && (
                  <p className="text-[11px] font-mono text-stone-700">
                    Latest: {issue.latestMovement}
                  </p>
                )}

                {/* Consensus Progress Bar */}
                <div className="space-y-1 pt-1 border-t border-stone-300">
                  <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                    <span className="text-stone-700 uppercase">Bipartisan Consensus</span>
                    <span className="text-[#1A1A1A] tabular-nums">{consensus}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Bipartisan consensus for ${issue.title}`}
                    aria-valuenow={consensus}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 w-full bg-stone-200 border border-stone-500 overflow-hidden"
                  >
                    <div className="h-full bg-[#1A1A1A]" style={{ width: `${consensus}%` }} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleExpand(issue.id)}
                  aria-expanded={showViewpoints}
                  className="w-full flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-stone-700 hover:text-[#1A1A1A] pt-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  <span>{showViewpoints ? "Hide Pro & Con Arguments" : "Read Pro & Con Arguments"}</span>
                  {showViewpoints ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {showViewpoints && issue.viewpoints && (
                  <div className="grid grid-cols-1 gap-2 pt-2 border-t border-stone-300 text-xs">
                    <div className="bg-[#FAF7F0] p-2.5 border border-emerald-900/40">
                      <span className="font-mono font-bold text-emerald-950 block uppercase text-[10px]">
                        Arguments For
                      </span>
                      <p className="text-stone-800 mt-0.5 leading-relaxed">{issue.viewpoints.pro}</p>
                    </div>
                    <div className="bg-[#FAF7F0] p-2.5 border border-rose-900/40">
                      <span className="font-mono font-bold text-rose-950 block uppercase text-[10px]">
                        Arguments Against
                      </span>
                      <p className="text-stone-800 mt-0.5 leading-relaxed">{issue.viewpoints.con}</p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
