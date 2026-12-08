import React, { useState, useRef, useEffect } from "react";
import { Send, Landmark, HelpCircle as AskIcon, Sparkles, Loader2 } from "lucide-react";
import { ChatMessage } from "../types";

export default function StandaloneChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "initial",
      role: "assistant",
      content:
        "Welcome to the Sentinel AI Policy Desk. I am your non-partisan senior congressional researcher.\n\nAsk me anything about pending acts, roll-call voting alignments, Liberty & Prosperity Index scorecards, or constitutional procedure. Try any of the research prompts on the right!",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    }
  ]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(msgText: string) {
    if (!msgText.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: "user",
      content: msgText,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setLoading(true);

    try {
      const resp = await fetch("/api/legislation/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msgText })
      });

      if (!resp.ok) {
        throw new Error("Endpoint reached but query failed");
      }

      const data = await resp.json();
      const aiMsg: ChatMessage = {
        id: Math.random().toString(),
        role: "assistant",
        content: data.response,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      console.warn("Standalone chat notice:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: Math.random().toString(),
          role: "assistant",
          content:
            "I encountered a temporary communication issue reaching the research desk. Please try your question again in a moment.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  const suggestionPrompts = [
    "Which representative has the worst grade on the Liberty & Prosperity Index?",
    "Who are the top-rated and lowest-rated representatives in Congress?",
    "Detail Sen. Elizabeth Warren's Liberty Index grade and voting history.",
    "What are the major structural differences between a House bill and a Senate bill?",
    "Tell me about the recent bipartisan farm and crop credit re-authorizations.",
    "Detail how the FAA re-authorization impacts passenger rights regarding wheelchair support."
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Desk Header */}
      <div className="border-b-2 border-[#1A1A1A] pb-3 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-stone-600 block mb-1">
            CONGRESSIONAL RESEARCH BUREAU • DIRECT INQUIRY DESK
          </span>
          <h2 className="text-2xl font-display font-black text-[#1A1A1A] flex items-center gap-2">
            <AskIcon className="h-6 w-6 text-amber-700" />
            Sentinel AI Policy Analyst
          </h2>
        </div>
        <p className="text-xs font-serif italic text-stone-600">
          Non-partisan, search-grounded analysis of 119th U.S. Congress legislation &amp; scorecards
        </p>
      </div>

      {/* Main double column: Chat box & Quick help reference */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-stretch">
        {/* Chat window (Left 3 cols) */}
        <div className="lg:col-span-3 bg-[#FAF7F0] rounded-none border-2 border-[#1A1A1A] p-5 flex flex-col h-[560px] justify-between shadow-sm">
          {/* Messages scroll box */}
          <div className="flex-1 overflow-y-auto pr-1 space-y-4 max-h-[460px] scrollbar-thin">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col max-w-[85%] ${
                  m.role === "user" ? "ml-auto items-end animate-fade-in" : "mr-auto items-start"
                }`}
              >
                <div
                  className={`p-4 rounded-none text-xs leading-relaxed whitespace-pre-line ${
                    m.role === "user"
                      ? "bg-[#1A1A1A] text-[#FBF9F5] font-medium shadow-xs"
                      : "bg-white text-stone-900 border border-stone-300"
                  }`}
                >
                  {m.content}
                </div>
                <span className="text-[9px] font-mono text-stone-500 mt-1.5 px-1">{m.timestamp}</span>
              </div>
            ))}
            {loading && (
              <div className="flex items-center space-x-2 text-stone-700 text-xs pl-2 animate-pulse">
                <Loader2 className="h-4 w-4 animate-spin text-amber-700" />
                <span className="font-mono">Cross-referencing congressional records &amp; scorecards...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Form input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(inputValue);
            }}
            className="flex items-center gap-2 mt-4 pt-3 border-t border-stone-300"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask Sentinel AI about any bill, representative grade, or roll-call vote..."
              disabled={loading}
              className="flex-1 bg-white focus:bg-[#FBF9F5] border border-stone-400 focus:border-[#1A1A1A] focus:outline-none rounded-none px-4 py-2.5 text-xs text-stone-900 font-sans transition-all"
            />
            <button
              type="submit"
              id="standalone-chat-submit"
              disabled={loading || !inputValue.trim()}
              className="px-4 py-2.5 bg-[#1A1A1A] hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-400 text-[#FBF9F5] rounded-none transition-all cursor-pointer font-mono text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <span>Ask</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* Suggested Prompts sidebar (Right 1 col) */}
        <div className="bg-[#1A1A1A] text-[#FBF9F5] rounded-none p-5 flex flex-col justify-between shadow-sm border-2 border-[#1A1A1A]">
          <div className="space-y-4">
            <h3 className="text-xs font-mono font-bold tracking-widest text-amber-400 uppercase flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Research Dispatches
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed font-serif">
              Select any pre-compiled inquiry below to run an immediate cross-referenced lookup:
            </p>

            <div className="space-y-2.5">
              {suggestionPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(prompt)}
                  disabled={loading}
                  className="w-full text-left p-3 rounded-none bg-stone-900 hover:bg-stone-800 border border-stone-700 hover:border-amber-400/50 text-xs text-stone-200 line-clamp-2 hover:text-white transition-all duration-200 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-stone-800 pt-4 mt-4">
            <div className="flex gap-2 items-center text-[10px] text-stone-400 font-mono">
              <Landmark className="h-3.5 w-3.5 text-amber-400" />
              <span>NON-PARTISAN LEGISLATIVE ARCHIVE</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
