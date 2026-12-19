import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Landmark,
  HelpCircle,
  Sparkles,
  Loader2,
  X,
  Copy,
  Check,
  ClipboardPaste,
  AlertTriangle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { AiInquiryContext, ChatMessage } from "../types";

interface StandaloneChatProps {
  initialContext?: AiInquiryContext | null;
  onClearContext?: () => void;
}

const DEFAULT_PROMPTS = [
  "Which lawmakers hold the highest and lowest scores on the Liberty & Prosperity Index?",
  "Summarize the major bills moving through the 119th Congress this week.",
  "Explain how a bill moves from a House standing committee to a Senate roll-call vote.",
  "Compare recent bipartisan legislation on energy grid reliability and healthcare costs.",
  "How is the non-partisan Liberty & Prosperity Index calculated across its three pillars?",
];

export default function StandaloneChat({
  initialContext = null,
  onClearContext,
}: StandaloneChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "initial",
      role: "assistant",
      content:
        "Welcome to the Sentinel AI Policy Desk. Ask any question about 119th Congress bills, floor roll-call votes, or lawmaker scorecards.\n\nTip: Click \"Ask AI\" on any bill or politician anywhere in The Citizens Sentinel to pin it here automatically, or paste a copied brief below.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [copiedContext, setCopiedContext] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [localPastedBrief, setLocalPastedBrief] = useState<string | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastContextKeyRef = useRef<string | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Announce when a new bill/legislator context is handed off from another view
  useEffect(() => {
    if (!initialContext) {
      lastContextKeyRef.current = null;
      return;
    }
    const key = `${initialContext.kind}:${initialContext.id}:${initialContext.title}`;
    if (lastContextKeyRef.current === key) return;
    lastContextKeyRef.current = key;

    setLocalPastedBrief(null);
    setErrorMessage(null);
    setLastFailedPrompt(null);
    setLiveAnnouncement(`Loaded context for ${initialContext.title}. Ready for your question.`);
    setMessages((prev) => [
      ...prev,
      {
        id: `ctx-${Date.now()}`,
        role: "assistant",
        content: `Pinned ${initialContext.kind.toUpperCase()} context: ${initialContext.id} — ${initialContext.title}.\n\nChoose one of the tailored questions below or ask anything specific about this record.`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
  }, [initialContext]);

  const activeSuggestions =
    initialContext?.suggestedPrompts && initialContext.suggestedPrompts.length > 0
      ? initialContext.suggestedPrompts
      : DEFAULT_PROMPTS;

  async function handleSend(msgText: string, isRetry = false) {
    const trimmed = msgText.trim();
    if (!trimmed || loading) return;

    setErrorMessage(null);
    setLastFailedPrompt(null);

    if (!isRetry) {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputValue("");
    }

    setLoading(true);
    setLiveAnnouncement("Sentinel AI is analyzing congressional records.");

    const billContextPayload = initialContext
      ? {
          id: initialContext.id,
          title: initialContext.title,
          status: initialContext.status,
          synopsis: initialContext.summary,
          category: initialContext.category,
          details: initialContext.copyText,
          ...(initialContext.raw || {}),
        }
      : localPastedBrief
      ? {
          id: "Pasted Civic Brief",
          title: "User-Provided Bill or Lawmaker Brief",
          synopsis: localPastedBrief,
        }
      : undefined;

    try {
      const resp = await fetch("/api/legislation/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          billContext: billContextPayload,
        }),
      });

      if (!resp.ok) {
        throw new Error(`Policy desk returned HTTP ${resp.status}.`);
      }

      const data = await resp.json();
      const answerText =
        typeof data?.response === "string" && data.response.trim()
          ? data.response
          : "No response text was returned from the congressional research desk.";

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
      setLiveAnnouncement("Sentinel AI posted a new answer.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Temporary communication issue reaching the Sentinel AI research desk.";
      setErrorMessage(msg);
      setLastFailedPrompt(trimmed);
      setLiveAnnouncement(`Error: ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  const handlePasteFromClipboard = async () => {
    setPasteNotice(null);
    if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
      try {
        const text = (await navigator.clipboard.readText()).trim();
        if (text) {
          setLocalPastedBrief(text);
          onClearContext?.();
          setShowPasteBox(false);
          setPasteNotice("Pasted brief pinned to Sentinel AI.");
          setTimeout(() => setPasteNotice(null), 2500);
          return;
        }
      } catch {
        // Clipboard permission denied — open manual paste box gracefully
      }
    }
    setShowPasteBox((prev) => !prev);
  };

  const handleCopyPinnedContext = () => {
    const text = initialContext?.copyText || localPastedBrief;
    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedContext(true);
    setTimeout(() => setCopiedContext(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Screen-reader polite status region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Editorial Desk Header */}
      <header className="bg-[#FAF7F0] border-y-4 border-double border-[#1A1A1A] p-4 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-stone-700">
            Congressional Research Bureau · Unified AI Desk
          </p>
          <h1 className="text-2xl sm:text-3xl font-headline font-black text-[#1A1A1A] flex items-center gap-2">
            <HelpCircle className="h-6 w-6 text-amber-800 shrink-0" aria-hidden="true" />
            <span>Sentinel AI Policy Analyst</span>
          </h1>
          <p className="text-xs sm:text-sm font-serif text-stone-700 max-w-2xl">
            One unified place to question any bill, roll-call vote, or lawmaker scorecard. Click &ldquo;Ask AI&rdquo; anywhere in the paper or paste a copied brief below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="px-3 py-2 border border-[#1A1A1A] bg-[#FBF9F5] hover:bg-stone-200 text-[#1A1A1A] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          >
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Paste Copied Brief</span>
          </button>
          {messages.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setMessages([messages[0]]);
                setErrorMessage(null);
                setLastFailedPrompt(null);
              }}
              className="px-3 py-2 border border-stone-400 bg-[#FBF9F5] hover:border-[#1A1A1A] text-stone-800 text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Thread</span>
            </button>
          )}
        </div>
      </header>

      {/* Optional Manual Paste Box (accessible fallback if browser blocks clipboard read) */}
      {showPasteBox && (
        <div className="bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="manual-paste-brief"
              className="text-xs font-mono font-bold uppercase text-[#1A1A1A]"
            >
              Paste Copied Bill, Vote, or Lawmaker Details
            </label>
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              aria-label="Close paste panel"
              className="p-1 text-stone-700 hover:text-[#1A1A1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <textarea
            id="manual-paste-brief"
            rows={4}
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            placeholder="Paste any copied bill summary, roll-call record, or politician profile here..."
            className="w-full p-2.5 bg-[#FBF9F5] border border-[#1A1A1A] text-xs font-serif text-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!pasteDraft.trim()}
              onClick={() => {
                setLocalPastedBrief(pasteDraft.trim());
                onClearContext?.();
                setPasteDraft("");
                setShowPasteBox(false);
              }}
              className="px-3.5 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] disabled:opacity-50 text-xs font-mono font-bold uppercase cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              Pin Brief to Chat
            </button>
          </div>
        </div>
      )}

      {pasteNotice && (
        <div
          role="status"
          className="p-2.5 bg-emerald-50 border border-emerald-900/50 text-xs font-mono text-emerald-950"
        >
          {pasteNotice}
        </div>
      )}

      {/* Pinned Context Card (either 1-click Ask AI handoff or Pasted Brief) */}
      {(initialContext || localPastedBrief) && (
        <section
          aria-label="Pinned research context"
          className="bg-[#F5F2EA] border-2 border-[#1A1A1A] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 bg-[#1A1A1A] text-[#FBF9F5] font-bold uppercase">
                Pinned {initialContext ? initialContext.kind : "Brief"}
              </span>
              {initialContext?.id && (
                <span className="font-bold text-[#1A1A1A]">{initialContext.id}</span>
              )}
              {initialContext?.status && (
                <span className="text-stone-700">· {initialContext.status}</span>
              )}
            </div>
            <h2 className="text-base font-headline font-black text-[#1A1A1A] leading-snug">
              {initialContext ? initialContext.title : "Pasted Legislative / Politician Brief"}
            </h2>
            {initialContext?.subtitle && (
              <p className="text-xs font-mono text-stone-700">{initialContext.subtitle}</p>
            )}
            <p className="text-xs font-serif text-stone-800 line-clamp-3 leading-relaxed">
              {initialContext ? initialContext.summary : localPastedBrief}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyPinnedContext}
              className="px-2.5 py-1.5 border border-[#1A1A1A] bg-[#FBF9F5] text-[#1A1A1A] hover:bg-stone-200 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              {copiedContext ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearContext?.();
                setLocalPastedBrief(null);
              }}
              aria-label="Remove pinned context"
              className="px-2.5 py-1.5 border border-stone-500 bg-[#FBF9F5] text-stone-800 hover:bg-rose-50 hover:text-rose-900 hover:border-rose-800 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unpin</span>
            </button>
          </div>
        </section>
      )}

      {/* Main Responsive Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Chat Thread (8 Cols) */}
        <section
          aria-label="Conversation with Sentinel AI"
          className="lg:col-span-8 bg-[#FAF7F0] border-2 border-[#1A1A1A] p-4 sm:p-5 flex flex-col min-h-[460px] sm:min-h-[540px] justify-between shadow-xs"
        >
          {/* Accessible Message Log */}
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            className="flex-1 overflow-y-auto pr-1 space-y-4 max-h-[430px]"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col max-w-[92%] sm:max-w-[85%] ${
                  m.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                }`}
              >
                <span className="text-[10px] font-mono font-bold uppercase text-stone-600 mb-1 px-0.5">
                  {m.role === "user" ? "You" : "Sentinel AI"} · {m.timestamp}
                </span>
                <div
                  className={`p-3.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    m.role === "user"
                      ? "bg-[#1A1A1A] text-[#FBF9F5] font-sans"
                      : "bg-[#FBF9F5] text-[#1A1A1A] border border-stone-400 font-serif"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div
                role="status"
                className="flex items-center gap-2 text-stone-800 text-xs font-mono p-2 bg-[#F5F2EA] border border-stone-400 w-fit"
              >
                <Loader2 className="h-4 w-4 animate-spin text-[#1A1A1A]" aria-hidden="true" />
                <span>Cross-referencing congressional records &amp; scorecards...</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 border-2 border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-rose-950"
              >
                <div className="flex items-start gap-2 text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => handleSend(lastFailedPrompt, true)}
                    className="px-3 py-1.5 bg-rose-900 text-[#FBF9F5] hover:bg-rose-800 text-[11px] font-mono font-bold uppercase inline-flex items-center gap-1 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(inputValue);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-4 pt-3 border-t-2 border-stone-300"
          >
            <label htmlFor="standalone-chat-input" className="sr-only">
              Ask Sentinel AI a question about bills, votes, or lawmakers
            </label>
            <input
              id="standalone-chat-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                initialContext
                  ? `Ask anything about ${initialContext.id} — ${initialContext.title}...`
                  : "Ask about any bill, representative grade, or roll-call vote..."
              }
              disabled={loading}
              className="flex-1 bg-[#FBF9F5] border border-[#1A1A1A] px-3.5 py-2.5 text-sm text-[#1A1A1A] placeholder:text-stone-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            />
            <button
              type="submit"
              id="standalone-chat-submit"
              disabled={loading || !inputValue.trim()}
              className="px-5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:bg-stone-300 disabled:text-stone-600 text-[#FBF9F5] transition-colors cursor-pointer font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <span>Ask</span>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </section>

        {/* Responsive Quick-Prompt Sidebar (4 Cols) */}
        <aside
          aria-labelledby="quick-prompts-heading"
          className="lg:col-span-4 bg-[#1A1A1A] text-[#FBF9F5] p-4 sm:p-5 flex flex-col justify-between border-2 border-[#1A1A1A] gap-4"
        >
          <div className="space-y-3.5">
            <h2
              id="quick-prompts-heading"
              className="text-xs font-mono font-bold tracking-widest text-amber-400 uppercase flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{initialContext ? "Questions for Pinned Item" : "Quick Research Prompts"}</span>
            </h2>
            <p className="text-xs text-stone-300 leading-relaxed font-serif">
              {initialContext
                ? `Tap any starter question below to inspect ${initialContext.id}:`
                : "Tap any prompt below for an immediate non-partisan brief:"}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {activeSuggestions.map((prompt, idx) => (
                <button
                  key={`${idx}-${prompt.slice(0, 16)}`}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  disabled={loading}
                  className="w-full text-left p-3 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 border border-stone-700 hover:border-amber-400 text-xs text-stone-100 leading-snug transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-stone-800 pt-3 flex items-center gap-2 text-[10px] text-stone-300 font-mono">
            <Landmark className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>NON-PARTISAN 119TH CONGRESS ARCHIVE</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
