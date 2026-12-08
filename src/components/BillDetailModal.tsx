import React, { useState, useEffect, useRef } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle,
  Flame,
  DollarSign,
  Send,
  BookOpen,
  MessageSquare,
  ChevronRight,
  Loader2,
  Copy,
  RefreshCw,
  Scale,
  Compass
} from "lucide-react";
import { PendingBillSummary, ChatMessage } from "../types";
import { parse as parsePartialJson } from "partial-json";

interface BillDetailModalProps {
  billId: string;
  onClose: () => void;
}

const SUGGESTED_QUESTIONS = [
  "Who is most affected if this bill passes?",
  "What are the main constitutional or fiscal concerns?",
  "What happens next in the legislative process?"
];

export default function BillDetailModal({ billId, onClose }: BillDetailModalProps) {
  const [summary, setSummary] = useState<Partial<PendingBillSummary> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [aiResponding, setAiResponding] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatSectionRef = useRef<HTMLElement>(null);
  const welcomeInitializedForBill = useRef<string | null>(null);

  // Escape-key dismissal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    welcomeInitializedForBill.current = null;
    setMessages([]);

    async function loadSummary() {
      try {
        setLoading(true);
        setError(null);
        setSummary({});

        const resp = await fetch(`/api/legislation/summarize-stream?id=${encodeURIComponent(billId)}`, {
          signal: controller.signal
        });
        if (!resp.ok) throw new Error(`Server returned HTTP ${resp.status}`);
        if (!resp.body) throw new Error("No response body");

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let accumulatedJson = "";
        let sseBuffer = "";

        while (active) {
          const { value, done } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split("\n\n");
          sseBuffer = frames.pop() || "";

          for (const frame of frames) {
            const line = frame.trim();
            if (line.startsWith("data: ")) {
              setLoading(false);
              try {
                const data = JSON.parse(line.substring(6));
                if (typeof data.chunk === "string") {
                  accumulatedJson += data.chunk;
                }
                try {
                  const partial = parsePartialJson(accumulatedJson);
                  if (active && partial && typeof partial === "object") {
                    setSummary(partial as Partial<PendingBillSummary>);
                  }
                } catch {
                  // Ignore incomplete partial JSON frames
                }
              } catch (e) {
                console.warn("SSE line notice:", e);
              }
            }
          }
        }
      } catch (err: any) {
        if (active && err?.name !== "AbortError") {
          console.warn("Bill summarize stream notice:", err);
          setError(err.message || "Unable to load the bill analysis. Please check your connection and retry.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSummary();
    return () => {
      active = false;
      controller.abort();
    };
  }, [billId, reloadNonce]);

  useEffect(() => {
    if (messages.length > 1) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    if (summary && summary.billId && welcomeInitializedForBill.current !== billId) {
      welcomeInitializedForBill.current = billId;
      setMessages([
        {
          id: "welcome",
          role: "assistant",
          content: `Ask any follow-up question about ${summary.billId}${summary.officialTitle ? ` (${summary.officialTitle})` : ""}. I can provide additional statutory context, committee history, state-level impacts, or fiscal details.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    }
  }, [billId, summary?.billId, summary?.officialTitle]);

  async function submitQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || aiResponding || !summary) return;

    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: "user",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputValue("");
    setAiResponding(true);

    try {
      const resp = await fetch("/api/legislation/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.content,
          billContext: summary
        })
      });

      let resJson;
      try {
        resJson = await resp.json();
      } catch {
        throw new Error("Connection failed");
      }

      if (!resp.ok) {
        throw new Error(resJson.error || "Connection failed");
      }

      const responseMsg: ChatMessage = {
        id: Math.random().toString(),
        role: "assistant",
        content: resJson.response,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages(prev => [...prev, responseMsg]);
    } catch (err: any) {
      console.warn("Bill chat query notice:", err);
      setMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          role: "assistant",
          content: err.message || "Unable to reach the research service right now. Please try again in a moment.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setAiResponding(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    await submitQuestion(inputValue);
  }

  const handleCopyMarkdown = () => {
    if (!summary) return;

    let md = `# ${summary.billId || billId} — ${summary.officialTitle || ""}\n\n`;
    md += `**Status:** ${summary.status || ""}\n`;
    md += `**Sponsor:** ${summary.sponsorName || ""} (${summary.sponsorPartyChamber || ""})\n\n`;
    md += `## Unbiased Summary\n${summary.plainSummary || ""}\n\n`;
    if (summary.backgroundContext) {
      md += `## Background & Legislative Context\n${summary.backgroundContext}\n\n`;
    }
    md += `## Key Provisions\n`;
    (summary.keyProvisions || []).forEach(p => (md += `- ${p}\n`));
    if (summary.potentialOutcomes && summary.potentialOutcomes.length > 0) {
      md += `\n## Potential Outcomes & Scenarios\n`;
      summary.potentialOutcomes.forEach(o => (md += `- ${o}\n`));
    }
    md += `\n## Pros (Arguments For)\n`;
    (summary.pros || []).forEach(p => (md += `- ${p}\n`));
    md += `\n## Cons (Arguments Against)\n`;
    (summary.cons || []).forEach(c => (md += `- ${c}\n`));
    if (summary.financialImpact) {
      md += `\n## Fiscal & CBO Impact\n${summary.financialImpact}\n`;
    }

    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 bg-stone-900/80 backdrop-blur-xs flex items-center justify-end z-50 animate-fade-in"
      id="bill-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-modal-title"
        className="w-full max-w-4xl bg-[#FAF7F0] border-l-0 sm:border-l-4 border-double border-[#1A1A1A] h-full flex flex-col shadow-2xl relative"
        id="bill-modal-container"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F5F2EA] border-b-2 border-[#1A1A1A] flex items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-2 min-w-0">
            <span id="bill-modal-title" className="px-2.5 py-1 text-xs font-mono font-bold bg-[#1A1A1A] text-[#FBF9F5]">
              {billId}
            </span>
            <span className="sepia-stamp text-[9px] hidden sm:inline-flex">
              ★ UNBIASED LEGISLATIVE BRIEFING ★
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!loading && summary && (
              <>
                <button
                  type="button"
                  onClick={() => chatSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
                  className="px-2.5 sm:px-3 py-1.5 bg-[#FAF7F0] text-[#1A1A1A] border border-[#1A1A1A] hover:bg-stone-200 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  <MessageSquare className="h-3 w-3" aria-hidden="true" />
                  <span>Ask AI</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-2.5 sm:px-3 py-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  {copied ? (
                    <span className="text-amber-400">Copied!</span>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span className="hidden sm:inline">Copy Brief</span>
                      <span className="sm:hidden">Copy</span>
                    </>
                  )}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              id="close-bill-modal"
              aria-label="Close bill detail dialog"
              className="p-1.5 bg-[#1A1A1A] text-[#FBF9F5] hover:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Single Unified Scrollable Body: Unbiased Summary + Context + Outcomes + Pros/Cons + Follow-Up AI Chat */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6" id="bill-modal-body">
          {loading && (
            <div className="space-y-6 animate-pulse font-mono" role="status" aria-live="polite">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                <div className="h-10 bg-stone-300 rounded-none"></div>
                <div className="h-10 bg-stone-300 rounded-none"></div>
                <div className="h-10 bg-stone-300 rounded-none"></div>
                <div className="h-10 bg-stone-300 rounded-none"></div>
              </div>
              <div className="space-y-2">
                <div className="h-4 bg-stone-300 w-1/4 rounded-none"></div>
                <div className="h-28 bg-[#F5F2EA] border border-[#1A1A1A] rounded-none p-4"></div>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="p-4 bg-rose-100 border-2 border-rose-900 flex items-start justify-between gap-3 text-rose-950 font-serif">
              <div className="flex items-start space-x-3">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-800" aria-hidden="true" />
                <div>
                  <h4 className="font-headline font-bold text-sm">Unable to Load Bill Briefing</h4>
                  <p className="text-xs text-rose-900 mt-1">{error}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce(n => n + 1)}
                className="inline-flex items-center gap-1.5 text-xs bg-rose-900 text-white px-3 py-1.5 font-mono font-bold uppercase cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {!loading && !error && summary && (
            <div className="space-y-6 font-serif">
              {/* Title & Core Digest */}
              <div className="border-b-2 border-[#1A1A1A] pb-4 space-y-2">
                <span className="sepia-stamp-emerald text-[9px]">
                  NON-PARTISAN CONGRESSIONAL BRIEF
                </span>
                <h2 className="text-lg sm:text-2xl font-headline font-black text-[#1A1A1A] leading-tight mt-1">
                  {summary.officialTitle || `Legislation ${billId}`}
                </h2>
                {summary.oneLiner && (
                  <p className="text-sm font-serif text-stone-900 bg-[#F5F2EA] p-3 border-l-4 border-[#1A1A1A]">
                    {summary.oneLiner}
                  </p>
                )}
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F5F2EA] p-4 border-2 border-[#1A1A1A] font-mono">
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">PRIMARY SPONSOR</span>
                  <span className="text-xs font-bold text-[#1A1A1A] mt-0.5 block">
                    {summary.sponsorName || "119th Congress Sponsor"}
                  </span>
                </div>
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">CHAMBER &amp; PARTY</span>
                  <span className="text-xs font-bold text-[#1A1A1A] mt-0.5 bg-stone-300 px-2 py-0.5 inline-block">
                    {summary.sponsorPartyChamber || "119th Congress"}
                  </span>
                </div>
                <div>
                  <span className="text-stone-600 text-[10px] font-bold block uppercase">CURRENT STATUS</span>
                  <span className="text-xs font-bold text-emerald-900 mt-0.5 block">
                    {summary.status || "Active Consideration"}
                  </span>
                </div>
              </div>

              {/* Unbiased Summary */}
              <section className="space-y-2" aria-labelledby="unbiased-summary-heading">
                <h3
                  id="unbiased-summary-heading"
                  className="text-xs font-headline font-black text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                >
                  <BookOpen className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                  <span>Unbiased Summary</span>
                </h3>
                <div className="text-sm font-serif text-[#1A1A1A] leading-relaxed bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                  {summary.plainSummary}
                </div>
              </section>

              {/* Background & Legislative Context */}
              {summary.backgroundContext && (
                <section className="space-y-2" aria-labelledby="background-context-heading">
                  <h3
                    id="background-context-heading"
                    className="text-xs font-headline font-black text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <Compass className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>Background &amp; Legislative Context</span>
                  </h3>
                  <div className="text-sm font-serif text-stone-900 leading-relaxed bg-[#F5F2EA] p-4 border border-[#1A1A1A]">
                    {summary.backgroundContext}
                  </div>
                </section>
              )}

              {/* Key Statutory Provisions */}
              {(summary.keyProvisions || []).length > 0 && (
                <section className="space-y-3" aria-labelledby="key-provisions-heading">
                  <h3
                    id="key-provisions-heading"
                    className="text-xs font-headline font-black text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <ChevronRight className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>What the Bill Does (Key Provisions)</span>
                  </h3>
                  <ul className="grid grid-cols-1 gap-2.5 font-serif text-xs">
                    {(summary.keyProvisions || []).map((prov, i) => (
                      <li key={i} className="flex gap-2.5 p-3 bg-[#F5F2EA] border border-[#1A1A1A]">
                        <CheckCircle className="h-4 w-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
                        <span className="text-stone-900 leading-relaxed">{prov}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Potential Outcomes & Scenarios */}
              {summary.potentialOutcomes && summary.potentialOutcomes.length > 0 && (
                <section className="space-y-3" aria-labelledby="potential-outcomes-heading">
                  <h3
                    id="potential-outcomes-heading"
                    className="text-xs font-headline font-black text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2 border-b border-stone-300 pb-1"
                  >
                    <Scale className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                    <span>Potential Outcomes &amp; Real-World Impact</span>
                  </h3>
                  <ul className="grid grid-cols-1 gap-2.5 font-serif text-xs">
                    {summary.potentialOutcomes.map((outcome, i) => (
                      <li key={i} className="flex gap-2.5 p-3 bg-[#F5F2EA] border border-[#1A1A1A]">
                        <span className="font-mono font-bold text-[#1A1A1A] shrink-0">0{i + 1}.</span>
                        <span className="text-stone-900 leading-relaxed">{outcome}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Pros & Cons */}
              <section aria-label="Arguments for and against" className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="bg-[#F5F2EA] border-2 border-emerald-900 p-4 space-y-2.5 font-serif">
                  <h4 className="font-headline font-black text-xs text-emerald-950 uppercase tracking-wider flex items-center gap-2 border-b border-emerald-900/30 pb-1">
                    <CheckCircle className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                    <span>Pros (Supporters&rsquo; Case)</span>
                  </h4>
                  <ul className="space-y-2">
                    {(summary.pros || []).map((pro, idx) => (
                      <li key={idx} className="text-xs text-stone-900 flex gap-1.5 leading-relaxed">
                        <span className="text-emerald-800 font-bold" aria-hidden="true">•</span>
                        <span>{pro}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#F5F2EA] border-2 border-rose-900 p-4 space-y-2.5 font-serif">
                  <h4 className="font-headline font-black text-xs text-rose-950 uppercase tracking-wider flex items-center gap-2 border-b border-rose-900/30 pb-1">
                    <Flame className="h-4 w-4 text-rose-800" aria-hidden="true" />
                    <span>Cons (Critics&rsquo; Concerns)</span>
                  </h4>
                  <ul className="space-y-2">
                    {(summary.cons || []).map((con, idx) => (
                      <li key={idx} className="text-xs text-stone-900 flex gap-1.5 leading-relaxed">
                        <span className="text-rose-800 font-bold" aria-hidden="true">•</span>
                        <span>{con}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>

              {/* Fiscal & CBO Impact */}
              {summary.financialImpact && (
                <section className="bg-[#F5F2EA] border-2 border-[#1A1A1A] p-4 space-y-2 font-serif" aria-labelledby="fiscal-outlook-heading">
                  <h4
                    id="fiscal-outlook-heading"
                    className="font-headline font-bold text-xs text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5"
                  >
                    <DollarSign className="h-4 w-4" aria-hidden="true" />
                    <span>Fiscal &amp; Budgetary Outlook (CBO Context)</span>
                  </h4>
                  <p className="text-xs text-stone-800 leading-relaxed">
                    {summary.financialImpact}
                  </p>
                </section>
              )}

              {/* Integrated Follow-Up AI Q&A Section */}
              <section
                ref={chatSectionRef}
                aria-labelledby="bill-qa-heading"
                className="pt-4 border-t-2 border-[#1A1A1A] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3
                      id="bill-qa-heading"
                      className="text-sm font-headline font-black text-[#1A1A1A] uppercase tracking-wider flex items-center gap-2"
                    >
                      <MessageSquare className="h-4 w-4 text-[#1A1A1A]" aria-hidden="true" />
                      <span>Ask AI About {summary.billId || billId}</span>
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Ask follow-up questions about specific clauses, amendments, affected groups, or voting dynamics.
                    </p>
                  </div>
                </div>

                {/* Quick question chips */}
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={aiResponding}
                      onClick={() => submitQuestion(q)}
                      className="px-2.5 py-1 text-[11px] font-mono bg-[#F5F2EA] hover:bg-stone-200 border border-stone-400 text-[#1A1A1A] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col bg-[#F5F2EA] border-2 border-[#1A1A1A] p-3 sm:p-4 font-serif space-y-3">
                  <div
                    role="log"
                    aria-live="polite"
                    className="max-h-72 overflow-y-auto space-y-3 pr-1 scrollbar-thin"
                  >
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[92%] sm:max-w-[85%] ${
                          msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                        }`}
                      >
                        <div
                          className={`p-3 text-xs leading-relaxed whitespace-pre-line border ${
                            msg.role === "user"
                              ? "bg-[#1A1A1A] text-[#FBF9F5] border-[#1A1A1A]"
                              : "bg-[#FAF7F0] text-[#1A1A1A] border-[#1A1A1A]"
                          }`}
                        >
                          {msg.content}
                        </div>
                        <span className="text-[10px] font-mono text-stone-600 mt-1 px-1">{msg.timestamp}</span>
                      </div>
                    ))}
                    {aiResponding && (
                      <div className="flex items-center space-x-2 text-stone-700 text-xs ml-1 font-mono animate-pulse">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1A1A1A]" aria-hidden="true" />
                        <span>Researching bill context...</span>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} className="flex items-center space-x-2 pt-2 border-t border-stone-300">
                    <label htmlFor="bill-chat-input" className="sr-only">
                      Ask a question about {summary.billId || billId}
                    </label>
                    <input
                      id="bill-chat-input"
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder={`Ask a question about ${summary.billId || billId}...`}
                      disabled={aiResponding}
                      className="flex-1 bg-[#FAF7F0] border-2 border-[#1A1A1A] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 px-3 sm:px-4 py-2 text-xs font-serif text-[#1A1A1A]"
                    />
                    <button
                      type="submit"
                      id="send-modal-chat"
                      aria-label="Send bill question"
                      disabled={aiResponding || !inputValue.trim()}
                      className="px-3.5 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:bg-stone-400 text-[#FBF9F5] text-xs font-mono font-bold uppercase tracking-wider transition cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Ask</span>
                    </button>
                  </form>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
