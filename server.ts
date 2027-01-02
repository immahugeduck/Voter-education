import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { Type, ThinkingLevel } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import {
  FALLBACK_ACCOMPLISHMENTS,
  FALLBACK_SESSIONS,
  FALLBACK_VOTES,
  FALLBACK_SUMMARIES,
  FALLBACK_LEGISLATORS,
  FALLBACK_ALERTS,
  DEFAULT_DAILY_BRIEF,
  DEFAULT_KEY_ISSUES
} from "./server/fallbacks";
import {
  fetchGovTrackVotes,
  fetchCongressGovVotes,
  generateDeterministicScorecard,
  getParsedLegislators,
  lookupCivicRepsByAddress,
  reverseGeocodeState
} from "./server/dataSources";
import {
  GEMINI_FLASH_MODEL,
  isExhaustionError,
  getCurrentKeyInUse,
  markCurrentKeyAsExhausted,
  markGeminiExhausted,
  markAnthropicExhausted,
  getGemini,
  getAnthropic,
  hasAIProvider,
  callAnthropicMessagesWithModelRetry,
  runGroundedQuery,
  generateOfflineChatReply,
  initSSEHeaders,
  sendSSEChunk,
  runProviderDiagnostics
} from "./server/aiClient";

dotenv.config();

// ==========================================
// FIREBASE ADMIN INITIALIZATION (OPTIONAL)
// ==========================================
let db: any = null;
try {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    if (config.projectId) {
      console.log(`[Firebase Admin] Initializing with project ${config.projectId} and database ${config.firestoreDatabaseId}`);
      const appInstance = getApps().length
        ? getApps()[0]
        : initializeApp({ projectId: config.projectId });
      db = getFirestore(appInstance, config.firestoreDatabaseId || "(default)");
    }
  }
} catch (err) {
  console.error("Failed to initialize firebase-admin using applet config", err);
}

if (!db) {
  if (process.env.FIREBASE_PROJECT_ID) {
    try {
      if (!getApps().length) {
        initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
      }
    } catch {
      // Non-fatal
    }
  } else {
    try {
      if (!getApps().length) {
        initializeApp();
      }
    } catch {
      // Non-fatal
    }
  }
  db = getApps().length ? getFirestore() : null;
}

const app = express();
const PORT = 3000;

app.use(express.json());

// ==========================================
// MEMORY & DISK CACHE ORCHESTRATION
// ==========================================
// Note: Bill summaries are cached exclusively in memory + local disk (.last-known-good-cache.json).
// All Firestore collections strictly match firebase-blueprint.json: users, votes, baseline_data, daily_backups.
const billSummariesMemoryCache = new Map<string, any>();
let isFirestoreDisabled = false;
const LAST_KNOWN_GOOD_CACHE_PATH = path.join(process.cwd(), ".last-known-good-cache.json");

const intervalCache: Record<string, { source: string; data: any; updatedAt: number; lastPulledAt?: string }> = {
  dailyBrief: { source: "cache", data: DEFAULT_DAILY_BRIEF, updatedAt: 0 },
  keyIssues: { source: "cache", data: DEFAULT_KEY_ISSUES, updatedAt: 0 },
  accomplishments: { source: "cache", data: FALLBACK_ACCOMPLISHMENTS, updatedAt: 0 },
  sessions: { source: "cache", data: FALLBACK_SESSIONS, updatedAt: 0 },
  votes: { source: "cache", data: FALLBACK_VOTES, updatedAt: 0 },
  alerts: { source: "cache", data: FALLBACK_ALERTS, updatedAt: 0 }
};

function getFormattedTodayDate(): string {
  return new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function getFormattedMonthYear(): string {
  return new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function persistLastKnownGoodToDisk(): void {
  try {
    const summariesObj: Record<string, any> = {};
    billSummariesMemoryCache.forEach((val, key) => {
      summariesObj[key] = val;
    });
    const payload = {
      savedAt: new Date().toISOString(),
      intervalCache,
      summaries: summariesObj
    };
    fs.writeFileSync(LAST_KNOWN_GOOD_CACHE_PATH, JSON.stringify(payload, null, 2), "utf8");
  } catch (err: any) {
    console.warn("[Disk Cache] Notice saving last-known-good API snapshot:", err?.message || err);
  }
}

function isStaleSnapshot(data: any, dateHint?: string): boolean {
  try {
    const jsonStr = JSON.stringify(data);
    if (
      jsonStr.includes("2026-05-16") ||
      jsonStr.includes("2026-06-12") ||
      jsonStr.includes("2026-06-03") ||
      jsonStr.includes("July 9, 2026")
    ) {
      return true;
    }
    if (dateHint) {
      const parsed = Date.parse(dateHint);
      if (!Number.isNaN(parsed) && Date.now() - parsed > 60 * 24 * 60 * 60 * 1000) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function loadLastKnownGoodFromDisk(): void {
  try {
    if (!fs.existsSync(LAST_KNOWN_GOOD_CACHE_PATH)) return;
    const raw = fs.readFileSync(LAST_KNOWN_GOOD_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.intervalCache) {
      for (const key of ["dailyBrief", "keyIssues", "accomplishments", "sessions", "votes", "alerts"]) {
        const entry = parsed.intervalCache[key];
        if (entry && entry.data && (Array.isArray(entry.data) ? entry.data.length > 0 : Object.keys(entry.data).length > 0)) {
          if (!isStaleSnapshot(entry.data, entry.lastPulledAt || parsed.savedAt)) {
            intervalCache[key] = {
              source: entry.source === "cache" ? "last_pulled_api" : entry.source,
              data: entry.data,
              updatedAt: entry.updatedAt || Date.now(),
              lastPulledAt: entry.lastPulledAt || parsed.savedAt
            };
          }
        }
      }
      console.log(`[Disk Cache] Hydrated most recently pulled API snapshot from ${parsed.savedAt}`);
    }
    if (parsed && parsed.summaries && typeof parsed.summaries === "object") {
      for (const [k, v] of Object.entries(parsed.summaries)) {
        billSummariesMemoryCache.set(k, v);
      }
    }
  } catch (err: any) {
    console.warn("[Disk Cache] Notice loading last-known-good API snapshot:", err?.message || err);
  }
}

function updateMostRecentApiCache(key: string, data: any, source: string = "live_api"): void {
  if (!data || (Array.isArray(data) && data.length === 0)) return;
  const nowIso = new Date().toISOString();
  intervalCache[key] = {
    source,
    data,
    updatedAt: Date.now(),
    lastPulledAt: nowIso
  };
  persistLastKnownGoodToDisk();
}

async function getFirebaseBaselineServer(dataType: string): Promise<{ data: any[]; backupDate: string; updatedAt: string; source: string; itemsCount: number } | null> {
  if (db && !isFirestoreDisabled) {
    try {
      const snap = await db.collection("baseline_data").doc(dataType).get();
      if (snap.exists) {
        const record = snap.data();
        if (record && Array.isArray(record.data) && record.data.length > 0) {
          if (!isStaleSnapshot(record.data, record.updatedAt || record.backupDate)) {
            return {
              data: record.data,
              backupDate: record.backupDate || new Date().toISOString().split("T")[0],
              updatedAt: record.updatedAt || new Date().toISOString(),
              source: record.source || "firebase_baseline",
              itemsCount: record.itemsCount || record.data.length
            };
          }
        }
      }
    } catch {
      isFirestoreDisabled = true;
    }
  }

  const entry = intervalCache[dataType];
  const cached = entry?.data;
  if (Array.isArray(cached) && cached.length > 0) {
    const pullIso = entry.lastPulledAt || (entry.updatedAt ? new Date(entry.updatedAt).toISOString() : new Date().toISOString());
    return {
      data: cached,
      backupDate: pullIso.split("T")[0],
      updatedAt: pullIso,
      source: entry.source || "last_pulled_api",
      itemsCount: cached.length
    };
  }
  return null;
}

async function saveFirebaseBaselineServer(dataType: string, items: any[], source: string = "live_api"): Promise<boolean> {
  if (!items || items.length === 0) return false;

  const todayStr = new Date().toISOString().split("T")[0];
  const nowIso = new Date().toISOString();
  const boundedItems = items.slice(0, 50);

  const record = {
    dataType,
    backupDate: todayStr,
    updatedAt: nowIso,
    itemsCount: boundedItems.length,
    source,
    data: boundedItems
  };

  updateMostRecentApiCache(dataType, boundedItems, source);

  if (db && !isFirestoreDisabled) {
    try {
      await db.collection("baseline_data").doc(dataType).set(record, { merge: true });
      return true;
    } catch {
      isFirestoreDisabled = true;
    }
  }
  return true;
}

async function createFirebaseDailyBackupServer(triggeredBy: string = "auto_scheduler"): Promise<any> {
  const todayStr = new Date().toISOString().split("T")[0];
  const nowIso = new Date().toISOString();

  const currentVotes = intervalCache.votes?.data?.length ? intervalCache.votes.data : FALLBACK_VOTES;
  const currentBills = intervalCache.accomplishments?.data?.length ? intervalCache.accomplishments.data : FALLBACK_ACCOMPLISHMENTS;
  const currentSessions = intervalCache.sessions?.data?.length ? intervalCache.sessions.data : FALLBACK_SESSIONS;
  const currentAlerts = intervalCache.alerts?.data?.length ? intervalCache.alerts.data : FALLBACK_ALERTS;

  persistLastKnownGoodToDisk();

  const backupSummary = {
    backupId: todayStr,
    backupDate: todayStr,
    createdAt: nowIso,
    triggeredBy,
    billsCount: currentBills.length,
    votesCount: currentVotes.length,
    sessionsCount: currentSessions.length,
    alertsCount: currentAlerts.length,
    status: "completed",
    summary: `Daily snapshot saved with ${currentBills.length} bills, ${currentVotes.length} roll-call votes, and ${currentSessions.length} floor sessions.`
  };

  if (db && !isFirestoreDisabled) {
    try {
      await db.collection("daily_backups").doc(todayStr).set(backupSummary, { merge: true });
      await db.collection("daily_backups").doc("latest").set(backupSummary, { merge: true });
    } catch {
      isFirestoreDisabled = true;
    }
  }

  return { success: true, backup: backupSummary };
}

async function loadBaselineOnStartup(): Promise<void> {
  loadLastKnownGoodFromDisk();
  console.log("[Firebase Baseline Server] Checking baseline storage on boot...");
  try {
    const [fbVotes, fbAccomplishments, fbSessions, fbAlerts] = await Promise.allSettled([
      getFirebaseBaselineServer("votes"),
      getFirebaseBaselineServer("accomplishments"),
      getFirebaseBaselineServer("sessions"),
      getFirebaseBaselineServer("alerts")
    ]);

    if (fbVotes.status === "fulfilled" && fbVotes.value && fbVotes.value.source !== "cache") {
      intervalCache.votes = {
        source: fbVotes.value.source,
        data: fbVotes.value.data,
        updatedAt: Date.now(),
        lastPulledAt: fbVotes.value.updatedAt
      };
    }

    if (fbAccomplishments.status === "fulfilled" && fbAccomplishments.value && fbAccomplishments.value.source !== "cache") {
      intervalCache.accomplishments = {
        source: fbAccomplishments.value.source,
        data: fbAccomplishments.value.data,
        updatedAt: Date.now(),
        lastPulledAt: fbAccomplishments.value.updatedAt
      };
    }

    if (fbSessions.status === "fulfilled" && fbSessions.value && fbSessions.value.source !== "cache") {
      intervalCache.sessions = {
        source: fbSessions.value.source,
        data: fbSessions.value.data,
        updatedAt: Date.now(),
        lastPulledAt: fbSessions.value.updatedAt
      };
    }

    if (fbAlerts.status === "fulfilled" && fbAlerts.value && fbAlerts.value.source !== "cache") {
      intervalCache.alerts = {
        source: fbAlerts.value.source,
        data: fbAlerts.value.data,
        updatedAt: Date.now(),
        lastPulledAt: fbAlerts.value.updatedAt
      };
    }

    persistLastKnownGoodToDisk();
  } catch (err: any) {
    console.warn("[Firebase Baseline Server] Boot initialization notice:", err?.message || err);
  }
}

loadBaselineOnStartup();

// ==========================================
// SHARED JSON SCHEMAS FOR GROUNDED QUERIES
// ==========================================
const DailyBriefSchema = {
  type: Type.OBJECT,
  properties: {
    date: { type: Type.STRING },
    headline: { type: Type.STRING },
    summary: { type: Type.STRING },
    keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
    scheduledItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          chamber: { type: Type.STRING },
          topic: { type: Type.STRING },
          time: { type: Type.STRING },
          status: { type: Type.STRING }
        },
        required: ["chamber", "topic", "time", "status"]
      }
    },
    mediaHeat: { type: Type.INTEGER }
  },
  required: ["date", "headline", "summary", "keyTakeaways", "scheduledItems", "mediaHeat"]
};

const KeyIssuesSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      title: { type: Type.STRING },
      category: { type: Type.STRING },
      status: { type: Type.STRING },
      description: { type: Type.STRING },
      consensus: { type: Type.INTEGER },
      viewpoints: {
        type: Type.OBJECT,
        properties: {
          pro: { type: Type.STRING },
          con: { type: Type.STRING }
        },
        required: ["pro", "con"]
      },
      latestMovement: { type: Type.STRING }
    },
    required: ["id", "title", "category", "status", "description", "consensus", "viewpoints", "latestMovement"]
  }
};

const AccomplishmentsSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      title: { type: Type.STRING },
      category: { type: Type.STRING },
      outcome: { type: Type.STRING },
      date: { type: Type.STRING },
      synopsis: { type: Type.STRING },
      impact: { type: Type.STRING },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } }
    },
    required: ["id", "title", "category", "outcome", "date", "synopsis", "impact"]
  }
};

const SessionsSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      chamber: { type: Type.STRING },
      date: { type: Type.STRING },
      time: { type: Type.STRING },
      topic: { type: Type.STRING },
      status: { type: Type.STRING },
      importance: { type: Type.STRING },
      details: { type: Type.STRING }
    },
    required: ["chamber", "date", "topic", "status", "importance"]
  }
};

const VotesSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      billId: { type: Type.STRING },
      billTitle: { type: Type.STRING },
      rollCallNum: { type: Type.STRING },
      votedChamber: { type: Type.STRING },
      date: { type: Type.STRING },
      question: { type: Type.STRING },
      result: { type: Type.STRING },
      yeas: { type: Type.INTEGER },
      nays: { type: Type.INTEGER },
      isHighlyDisputed: { type: Type.BOOLEAN },
      partyBreakdown: { type: Type.STRING }
    },
    required: ["billId", "billTitle", "votedChamber", "date", "question", "result", "yeas", "nays"]
  }
};

const SummarySchema = {
  type: Type.OBJECT,
  properties: {
    billId: { type: Type.STRING },
    officialTitle: { type: Type.STRING },
    status: { type: Type.STRING },
    sponsorName: { type: Type.STRING },
    sponsorPartyChamber: { type: Type.STRING },
    oneLiner: { type: Type.STRING },
    plainSummary: { type: Type.STRING },
    backgroundContext: { type: Type.STRING },
    potentialOutcomes: { type: Type.ARRAY, items: { type: Type.STRING } },
    keyProvisions: { type: Type.ARRAY, items: { type: Type.STRING } },
    pros: { type: Type.ARRAY, items: { type: Type.STRING } },
    cons: { type: Type.ARRAY, items: { type: Type.STRING } },
    financialImpact: { type: Type.STRING }
  },
  required: [
    "billId",
    "officialTitle",
    "status",
    "oneLiner",
    "plainSummary",
    "backgroundContext",
    "potentialOutcomes",
    "keyProvisions",
    "pros",
    "cons"
  ]
};

const AlertsSchema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      billId: { type: Type.STRING },
      billTitle: { type: Type.STRING },
      billUrl: { type: Type.STRING },
      scheduledTime: { type: Type.STRING },
      importance: { type: Type.STRING },
      plainSummary: { type: Type.STRING },
      predictedVotes: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            legislatorId: { type: Type.STRING },
            legislatorName: { type: Type.STRING },
            prediction: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            reasoning: { type: Type.STRING }
          },
          required: ["legislatorId", "legislatorName", "prediction", "confidence", "reasoning"]
        }
      }
    },
    required: ["id", "billId", "billTitle", "billUrl", "scheduledTime", "importance", "plainSummary", "predictedVotes"]
  }
};

// ==========================================
// BACKGROUND PERIODIC PREFETCH SCHEDULER
// ==========================================
let isPrefetching = false;

async function prefetchIntervalData(): Promise<void> {
  if (isPrefetching) return;
  isPrefetching = true;
  console.log("[Background Scheduler] Starting periodic pre-fetch of live congressional intelligence...");

  const todayFormatted = getFormattedTodayDate();
  const monthYearFormatted = getFormattedMonthYear();

  try {
    try {
      const congressKey = process.env.CONGRESS_API_KEY;
      if (congressKey) {
        const liveVotes = await fetchCongressGovVotes(congressKey);
        if (liveVotes && liveVotes.length > 0) {
          await saveFirebaseBaselineServer("votes", liveVotes, "congress.gov");
        }
      } else {
        const liveVotes = await fetchGovTrackVotes();
        if (liveVotes && liveVotes.length > 0) {
          await saveFirebaseBaselineServer("votes", liveVotes, "govtrack");
        }
      }
    } catch (voteErr: any) {
      console.warn("[Background Scheduler] Live vote pre-fetch notice:", voteErr?.message || voteErr);
    }

    if (hasAIProvider()) {
      try {
        const prompt = `Generate a comprehensive "Congress Today" daily executive summary for the 119th Congress as of ${todayFormatted} (${monthYearFormatted}).
        Synthesize the most recent roll call votes, scheduled committee hearings, and key national legislative focus areas into a single highly polished daily update.
        The response MUST be valid JSON containing:
        - date: string ("${todayFormatted}")
        - headline: string (a concise highlight of today's focus)
        - summary: string (a 2-3 paragraph thorough overview of what is happening in the House, the Senate, major upcoming decisions, and any hot bipartisan debates)
        - keyTakeaways: array of strings (3 bullet points highlighting major items like key passages or votes)
        - scheduledItems: array of objects representing today's floor activity, each with 'chamber', 'topic', 'time', and 'status'
        - mediaHeat: number (1 to 100 rating of media heat/congressional activity)`;
        const data = await runGroundedQuery(prompt, DailyBriefSchema, 60000);
        if (data) updateMostRecentApiCache("dailyBrief", data, "live_cached");
      } catch (err: any) {
        console.log("[Background Scheduler] Daily Brief pre-fetch deferred (serving cached snapshot):", err?.message || err);
      }

      await new Promise(resolve => setTimeout(resolve, 2000));

      try {
        const prompt = `Provide a list of 5 major, ongoing high-level legislative key issues being actively tracked or debated in the US Congress as of ${monthYearFormatted}.
        Include details like title, category, status, description, consensus progress (0-100), major opposing viewpoints, and a brief summary of the latest legislative movement.`;
        const data = await runGroundedQuery(prompt, KeyIssuesSchema, 60000);
        if (data) updateMostRecentApiCache("keyIssues", data, "live_cached");
      } catch (err: any) {
        console.log("[Background Scheduler] Key Issues pre-fetch deferred (serving cached snapshot):", err?.message || err);
      }

      await new Promise(resolve => setTimeout(resolve, 2000));

      try {
        const prompt = `Provide a comprehensive list of what the US Congress actually accomplished, voted on, or passed in the last 15 days leading up to ${todayFormatted} (${monthYearFormatted}). Include bill codes, categories, status, outcome dates (in YYYY-MM-DD format for ${monthYearFormatted}), clear synopses, and real-world impacts.`;
        const data = await runGroundedQuery(prompt, AccomplishmentsSchema, 60000);
        if (data) await saveFirebaseBaselineServer("accomplishments", data, "live_ai");
      } catch (err: any) {
        console.log("[Background Scheduler] Accomplishments pre-fetch deferred (serving cached snapshot):", err?.message || err);
      }

      await new Promise(resolve => setTimeout(resolve, 2000));

      try {
        const prompt = `List upcoming legislative sessions, key debates, and committee hearings for both the US Senate and House of Representatives scheduled around ${todayFormatted} (${monthYearFormatted}). Include dates, times, topic areas, current scheduled statuses and detailed descriptions.`;
        const data = await runGroundedQuery(prompt, SessionsSchema, 60000);
        if (data) await saveFirebaseBaselineServer("sessions", data, "live_ai");
      } catch (err: any) {
        console.log("[Background Scheduler] Sessions pre-fetch deferred (serving cached snapshot):", err?.message || err);
      }
    }
  } catch (globalErr) {
    console.error("[Background Scheduler] Global pre-fetch cycle error:", globalErr);
  } finally {
    isPrefetching = false;
    console.log("[Background Scheduler] Periodic pre-fetch cycle completed.");
  }
}

setTimeout(() => {
  prefetchIntervalData();
}, 3000);

setInterval(() => {
  prefetchIntervalData();
}, 30 * 60 * 1000);

// ==========================================
// HELPER: BILL SUMMARY FALLBACK SYNTHESIS
// ==========================================
function getFallbackSummaryForBill(billId: string) {
  const cleanId = billId.toUpperCase().trim();
  const cacheDocId = billId.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (billSummariesMemoryCache.has(cacheDocId)) {
    return billSummariesMemoryCache.get(cacheDocId);
  }
  if (FALLBACK_SUMMARIES[cleanId]) {
    const base = FALLBACK_SUMMARIES[cleanId];
    return {
      ...base,
      billId,
      backgroundContext:
        (base as any).backgroundContext ||
        `${base.officialTitle} (${billId}) was introduced in the 119th Congress by ${base.sponsorName} (${base.sponsorPartyChamber}) to address existing statutory gaps and modernize federal oversight. Current status: ${base.status}.`,
      potentialOutcomes:
        (base as any).potentialOutcomes || [
          `If enacted: Direct implementation of ${base.officialTitle} across federal agencies and state programs, accompanied by ${base.financialImpact || "updated CBO appropriations"}.`,
          "If amended or delayed in committee: Core funding and enforcement thresholds may be narrowed during bicameral conference negotiations."
        ]
    };
  }

  const recentBill = (intervalCache.accomplishments?.data || []).find(
    (b: any) => String(b.id || "").toUpperCase().trim() === cleanId
  );
  if (recentBill) {
    return {
      billId: recentBill.id || billId,
      officialTitle: recentBill.title || `Legislation ${billId}`,
      status: `${recentBill.outcome || "Active"} (${recentBill.date || getFormattedMonthYear()})`,
      sponsorName: recentBill.sponsor || "119th Congress Sponsor",
      sponsorPartyChamber: recentBill.category || "119th Congress",
      oneLiner: recentBill.synopsis || "Active legislation tracked in the 119th Congress.",
      plainSummary: `${recentBill.synopsis || ""} ${recentBill.impact || ""}`.trim(),
      backgroundContext: `Introduced under the ${recentBill.category || "Federal Policy"} docket of the 119th Congress, ${recentBill.id || billId} responds to ongoing legislative priorities and statutory expirations as of ${recentBill.date || getFormattedMonthYear()}.`,
      potentialOutcomes: [
        `Primary Outcome: ${recentBill.impact || "Establishes updated federal guidelines and agency execution benchmarks."}`,
        "Implementation Path: Federal agencies and state counterparts must issue compliance and funding rules within statutory deadlines.",
        "Oversight Outlook: Subject to periodic Congressional committee review and GAO performance audits."
      ],
      keyProvisions: [
        recentBill.synopsis || `Core statutory framework under ${billId}.`,
        recentBill.impact || "Direct operational and budgetary implementation directives.",
        "Includes Congressional oversight and periodic agency reporting mandates."
      ],
      pros: [
        recentBill.impact || "Addresses current legislative priorities identified in the 119th Congress.",
        "Establishes clear statutory timelines and program accountability."
      ],
      cons: [
        "Subject to ongoing committee markups and fiscal appropriations constraints.",
        "Requires inter-agency coordination across state and federal jurisdictions."
      ],
      financialImpact: "Subject to Congressional Budget Office (CBO) scoring and FY2027 appropriations review."
    };
  }

  const recentVote = (intervalCache.votes?.data || []).find(
    (v: any) => String(v.billId || "").toUpperCase().trim() === cleanId
  );
  if (recentVote) {
    return {
      billId: recentVote.billId || billId,
      officialTitle: recentVote.billTitle || `Legislation ${billId}`,
      status: `${recentVote.result || "Voted"} in ${recentVote.votedChamber || "Congress"} (${recentVote.date || getFormattedMonthYear()})`,
      sponsorName: `${recentVote.votedChamber || "Congressional"} Floor Manager`,
      sponsorPartyChamber: `${recentVote.votedChamber || "119th Congress"} (${recentVote.rollCallNum || "Roll Call"})`,
      oneLiner: `${recentVote.question || "Floor vote"}: ${recentVote.result} (${recentVote.yeas} Yea - ${recentVote.nays} Nay).`,
      plainSummary: `${recentVote.billTitle} (${recentVote.billId}) was voted on in the ${recentVote.votedChamber} on ${recentVote.date} under Roll Call ${recentVote.rollCallNum}. The question "${recentVote.question}" resulted in "${recentVote.result}" with ${recentVote.yeas} Yeas and ${recentVote.nays} Nays. ${recentVote.partyBreakdown || ""}`,
      backgroundContext: `Floor action in the ${recentVote.votedChamber} on ${recentVote.date} brought ${recentVote.billId} to a recorded roll call (${recentVote.rollCallNum}) on the question: "${recentVote.question}".`,
      potentialOutcomes: [
        `Immediate Floor Effect: Measure ${recentVote.result} by a margin of ${recentVote.yeas} Yea to ${recentVote.nays} Nay.`,
        "Next Procedural Step: Advances to the opposite chamber or executive enrollment depending on bicameral concurrence."
      ],
      keyProvisions: [
        `Roll Call ${recentVote.rollCallNum}: ${recentVote.question} (${recentVote.yeas} Yea – ${recentVote.nays} Nay).`,
        recentVote.partyBreakdown || "Recorded floor tally across House and Senate party caucuses.",
        "Advances legislative text according to 119th Congress floor procedures."
      ],
      pros: [
        `Supported by ${recentVote.yeas} members in the recorded ${recentVote.votedChamber} roll call.`,
        "Provides on-the-record legislative accountability for constituents."
      ],
      cons: [
        `Opposed by ${recentVote.nays} members citing policy, fiscal, or procedural objections.`,
        recentVote.isHighlyDisputed ? "Generated sharp partisan division during floor consideration." : "Requires bicameral alignment before enactment."
      ],
      financialImpact: "Evaluated under current 119th Congress CBO budget baselines."
    };
  }

  return {
    billId,
    officialTitle: `Legislation Summary concerning ${billId}`,
    status: `Active Review (${getFormattedMonthYear()})`,
    sponsorName: "Congressional Sponsor",
    sponsorPartyChamber: "119th Congress",
    oneLiner: "An action-focused legislative measure under active review in the 119th Congress.",
    plainSummary: `This bill (${billId}) seeks to establish modern policy standards, coordinate inter-agency resources, and streamline resource distribution inside the specified public sectors. It focuses on reducing procedural delays and enhancing program accountability.`,
    backgroundContext: `${billId} is under active consideration in the 119th Congress to update existing federal statutory authority, clarify agency jurisdiction, and establish measurable implementation standards.`,
    potentialOutcomes: [
      "If enacted: Federal agencies will establish updated compliance rules and distribute authorized program funds to states and municipalities.",
      "If held in committee: Provisions may be folded into a broader omnibus or reauthorization package later in the session."
    ],
    keyProvisions: [
      "Establishes a unified regulatory committee to streamline administrative processes.",
      "Allocates structured discretionary program support to municipal and state levels.",
      "Requires quarterly evaluation and performance reports to oversight panels."
    ],
    pros: [
      "Addresses long-standing regulatory ambiguities.",
      "Streamlines access to vital federal programs."
    ],
    cons: [
      "Requires new administrative guidelines and compliance measures.",
      "Relies heavily on discretionary budgeting allocations."
    ],
    financialImpact: "Subject to standard Congressional appropriations and annual federal oversight review."
  };
}

// ==========================================
// LEGISLATIVE API ROUTES
// ==========================================

app.get("/api/legislation/daily-brief", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.dailyBrief.updatedAt > 0) {
    return res.json(intervalCache.dailyBrief);
  }
  const todayFormatted = getFormattedTodayDate();
  const monthYearFormatted = getFormattedMonthYear();
  try {
    if (!hasAIProvider()) {
      return res.json(intervalCache.dailyBrief);
    }
    const prompt = `Generate a comprehensive "Congress Today" daily executive summary for the 119th Congress as of ${todayFormatted} (${monthYearFormatted}).
    Synthesize recent roll call votes, scheduled committee hearings, and key national media focus areas into a single highly polished daily update.
    The response MUST be valid JSON containing:
    - date: string ("${todayFormatted}")
    - headline: string (a concise highlight of today's focus)
    - summary: string (a 2-3 paragraph thorough overview of what is happening in the House, the Senate, major upcoming decisions, and any hot bipartisan debates)
    - keyTakeaways: array of strings (3 bullet points highlighting major items like key passages or votes)
    - scheduledItems: array of objects representing today's floor activity, each with 'chamber', 'topic', 'time', and 'status'
    - mediaHeat: number (1 to 100 rating of media heat/congressional activity)`;
    const data = await runGroundedQuery(prompt, DailyBriefSchema);
    updateMostRecentApiCache("dailyBrief", data, "live_cached");
    res.json(intervalCache.dailyBrief);
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Daily brief status: serving most recently pulled API snapshot.");
    res.json(intervalCache.dailyBrief);
  }
});

app.get("/api/legislation/key-issues", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.keyIssues.updatedAt > 0) {
    return res.json(intervalCache.keyIssues);
  }
  const monthYearFormatted = getFormattedMonthYear();
  try {
    if (!hasAIProvider()) {
      return res.json(intervalCache.keyIssues);
    }
    const prompt = `Provide a list of 5 major, ongoing high-level legislative key issues being actively tracked or debated in the US Congress during ${monthYearFormatted}.
    Include details like title, category, status, description, consensus progress (0-100), major opposing viewpoints, and a brief summary of the latest legislative movement.`;
    const data = await runGroundedQuery(prompt, KeyIssuesSchema);
    updateMostRecentApiCache("keyIssues", data, "live_cached");
    res.json(intervalCache.keyIssues);
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Key issues status: serving most recently pulled API snapshot.");
    res.json(intervalCache.keyIssues);
  }
});

app.get("/api/legislation/accomplishments", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.accomplishments.updatedAt > 0) {
    return res.json(intervalCache.accomplishments);
  }
  const todayFormatted = getFormattedTodayDate();
  const monthYearFormatted = getFormattedMonthYear();
  try {
    if (!hasAIProvider()) {
      const fbAccomplishments = await getFirebaseBaselineServer("accomplishments");
      if (fbAccomplishments && fbAccomplishments.data?.length > 0) {
        return res.json({ source: fbAccomplishments.source, backupDate: fbAccomplishments.backupDate, lastPulledAt: fbAccomplishments.updatedAt, data: fbAccomplishments.data });
      }
      return res.json(intervalCache.accomplishments);
    }
    const prompt = `Provide a comprehensive list of what the US Congress actually accomplished, voted on, or passed in the last 15 days leading up to ${todayFormatted} (${monthYearFormatted}). Include bill codes, categories, status, outcome dates (in YYYY-MM-DD format for ${monthYearFormatted}), clear synopses, and real-world impacts.`;
    const data = await runGroundedQuery(prompt, AccomplishmentsSchema);
    await saveFirebaseBaselineServer("accomplishments", data, "live_ai");
    res.json(intervalCache.accomplishments);
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Accomplishments status: serving most recently pulled API snapshot.");
    const fbAccomplishments = await getFirebaseBaselineServer("accomplishments");
    if (fbAccomplishments && fbAccomplishments.data?.length > 0) {
      return res.json({ source: fbAccomplishments.source, backupDate: fbAccomplishments.backupDate, lastPulledAt: fbAccomplishments.updatedAt, data: fbAccomplishments.data });
    }
    res.json(intervalCache.accomplishments);
  }
});

app.get("/api/legislation/sessions", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.sessions.updatedAt > 0) {
    return res.json(intervalCache.sessions);
  }
  const todayFormatted = getFormattedTodayDate();
  const monthYearFormatted = getFormattedMonthYear();
  try {
    if (!hasAIProvider()) {
      const fbSessions = await getFirebaseBaselineServer("sessions");
      if (fbSessions && fbSessions.data?.length > 0) {
        return res.json({ source: fbSessions.source, backupDate: fbSessions.backupDate, lastPulledAt: fbSessions.updatedAt, data: fbSessions.data });
      }
      return res.json(intervalCache.sessions);
    }
    const prompt = `List upcoming legislative sessions, key debates, and committee hearings for both the US Senate and House of Representatives scheduled around ${todayFormatted} (${monthYearFormatted}). Include dates, times, topic areas, current scheduled statuses and detailed descriptions.`;
    const data = await runGroundedQuery(prompt, SessionsSchema);
    await saveFirebaseBaselineServer("sessions", data, "live_ai");
    res.json(intervalCache.sessions);
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Sessions status: serving most recently pulled API snapshot.");
    const fbSessions = await getFirebaseBaselineServer("sessions");
    if (fbSessions && fbSessions.data?.length > 0) {
      return res.json({ source: fbSessions.source, backupDate: fbSessions.backupDate, lastPulledAt: fbSessions.updatedAt, data: fbSessions.data });
    }
    res.json(intervalCache.sessions);
  }
});

app.get("/api/legislation/votes", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.votes.updatedAt > 0 && (Date.now() - intervalCache.votes.updatedAt < 10 * 60 * 1000)) {
    return res.json(intervalCache.votes);
  }

  const apiKey = process.env.CONGRESS_API_KEY;
  if (apiKey) {
    try {
      console.log("[Congress.gov API] Fetching live roll call votes...");
      const data = await fetchCongressGovVotes(apiKey);
      if (data && data.length > 0) {
        await saveFirebaseBaselineServer("votes", data, "congress.gov");
        return res.json(intervalCache.votes);
      }
    } catch (err: any) {
      console.warn("Congress.gov API fetch failed, trying GovTrack as fallback:", err.message);
    }
  }

  try {
    console.log("[GovTrack] Querying latest roll call votes...");
    const data = await fetchGovTrackVotes();
    if (data && data.length > 0) {
      await saveFirebaseBaselineServer("votes", data, "govtrack");
      return res.json(intervalCache.votes);
    }
  } catch (err: any) {
    console.warn("Failed fetching live GovTrack votes, trying AI search-grounded fallback:", err.message);
  }

  if (intervalCache.votes.updatedAt > 0 && intervalCache.votes.source !== "cache" && intervalCache.votes.data?.length > 0) {
    return res.json(intervalCache.votes);
  }

  try {
    const todayFormatted = getFormattedTodayDate();
    const monthYearFormatted = getFormattedMonthYear();
    if (!hasAIProvider()) {
      const fbVotes = await getFirebaseBaselineServer("votes");
      if (fbVotes && fbVotes.data?.length > 0) {
        return res.json({ source: fbVotes.source, backupDate: fbVotes.backupDate, lastPulledAt: fbVotes.updatedAt, data: fbVotes.data });
      }
      return res.json(intervalCache.votes);
    }
    const prompt = `Detail 3 or 4 high-profile roll call votes cast in either the House of Representatives or the Senate during the past 2 weeks leading up to ${todayFormatted} (${monthYearFormatted}). Include billId, billTitle, chamber, roll call number, question, outcome, yea count, nay count, and a short visualizable breakdown of party splits.`;
    const data = await runGroundedQuery(prompt, VotesSchema);
    await saveFirebaseBaselineServer("votes", data, "live_ai");
    res.json(intervalCache.votes);
  } catch (fallbackErr: any) {
    if (isExhaustionError(fallbackErr)) markGeminiExhausted();
    console.log("Votes status: serving most recently pulled votes snapshot.");
    const fbVotes = await getFirebaseBaselineServer("votes");
    if (fbVotes && fbVotes.data?.length > 0) {
      return res.json({ source: fbVotes.source, backupDate: fbVotes.backupDate, lastPulledAt: fbVotes.updatedAt, data: fbVotes.data });
    }
    res.json(intervalCache.votes);
  }
});

app.get("/api/legislation/search", async (req, res) => {
  const query = req.query.q ? String(req.query.q) : "";
  if (!query) {
    const fbAccomplishments = await getFirebaseBaselineServer("accomplishments");
    if (fbAccomplishments && fbAccomplishments.data?.length > 0) {
      return res.json({ source: fbAccomplishments.source, backupDate: fbAccomplishments.backupDate, data: fbAccomplishments.data });
    }
    return res.json({ data: intervalCache.accomplishments.data || FALLBACK_ACCOMPLISHMENTS });
  }

  try {
    const baselineList = intervalCache.accomplishments?.data?.length ? intervalCache.accomplishments.data : FALLBACK_ACCOMPLISHMENTS;
    const filteredFallback = baselineList.filter(
      (b: any) =>
        b.title?.toLowerCase().includes(query.toLowerCase()) ||
        b.id?.toLowerCase().includes(query.toLowerCase()) ||
        b.synopsis?.toLowerCase().includes(query.toLowerCase()) ||
        b.category?.toLowerCase().includes(query.toLowerCase())
    );

    if (!hasAIProvider()) {
      return res.json({ source: "cache_search", data: filteredFallback.length ? filteredFallback : baselineList });
    }

    const prompt = `Search for any active, pending, or recently debated legislative bills in the 119th US Congress matching the user query: "${query}". Look up real bills. Return a list of matching items.`;
    const SearchSchema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          sponsor: { type: Type.STRING },
          dateIntroduced: { type: Type.STRING },
          status: { type: Type.STRING },
          category: { type: Type.STRING },
          oneLiner: { type: Type.STRING }
        },
        required: ["id", "title", "sponsor", "status", "oneLiner"]
      }
    };

    let data = await runGroundedQuery(prompt, SearchSchema);
    if (!data || data.length === 0) {
      data = filteredFallback;
    } else if (filteredFallback.length > 0) {
      const existingIds = new Set(data.map((d: any) => String(d.id || "").toUpperCase()));
      for (const fb of filteredFallback) {
        if (!existingIds.has(String(fb.id || "").toUpperCase())) {
          data.push(fb);
        }
      }
    }

    res.json({ source: "live", data });
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Search status: serving most recently pulled baseline bills.");
    const baselineList = intervalCache.accomplishments?.data?.length ? intervalCache.accomplishments.data : FALLBACK_ACCOMPLISHMENTS;
    const filtered = baselineList.filter(
      (b: any) =>
        b.title?.toLowerCase().includes(query.toLowerCase()) ||
        b.id?.toLowerCase().includes(query.toLowerCase())
    );
    res.json({ source: "fallback_search", data: filtered.length ? filtered : baselineList });
  }
});

app.get("/api/legislation/baseline/status", async (_req, res) => {
  try {
    const [fbVotes, fbBills, fbSessions] = await Promise.allSettled([
      getFirebaseBaselineServer("votes"),
      getFirebaseBaselineServer("accomplishments"),
      getFirebaseBaselineServer("sessions")
    ]);

    const votes = fbVotes.status === "fulfilled" ? fbVotes.value : null;
    const bills = fbBills.status === "fulfilled" ? fbBills.value : null;
    const sessions = fbSessions.status === "fulfilled" ? fbSessions.value : null;

    const todayStr = new Date().toISOString().split("T")[0];
    const lastBackupDate = votes?.backupDate || bills?.backupDate || todayStr;
    const lastBackupTime = votes?.updatedAt || bills?.updatedAt || new Date().toISOString();

    res.json({
      status: "active",
      lastBackupDate,
      lastBackupTime,
      billsCount: bills?.itemsCount || bills?.data?.length || 0,
      votesCount: votes?.itemsCount || votes?.data?.length || 0,
      sessionsCount: sessions?.itemsCount || sessions?.data?.length || 0,
      hasDailyBackup: lastBackupDate === todayStr,
      source: votes?.source || bills?.source || "last_pulled_api"
    });
  } catch (err: any) {
    res.status(500).json({ status: "error", message: err?.message || "Failed to get baseline status" });
  }
});

app.post("/api/legislation/baseline/sync", async (req, res) => {
  try {
    const { dataType, items, source } = req.body || {};
    if (!dataType || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid sync payload" });
    }
    if (!isStaleSnapshot(items) && ["accomplishments", "sessions", "votes", "alerts", "bills"].includes(dataType)) {
      await saveFirebaseBaselineServer(dataType, items, source || "client_firestore_sync");
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || "Failed to sync baseline" });
  }
});

app.post("/api/legislation/baseline/backup", async (_req, res) => {
  try {
    const result = await createFirebaseDailyBackupServer("manual_ui_trigger");
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Failed to run daily backup" });
  }
});

app.get("/api/legislation/baseline/latest", async (_req, res) => {
  try {
    const [fbVotes, fbBills, fbSessions, fbAlerts] = await Promise.allSettled([
      getFirebaseBaselineServer("votes"),
      getFirebaseBaselineServer("accomplishments"),
      getFirebaseBaselineServer("sessions"),
      getFirebaseBaselineServer("alerts")
    ]);

    res.json({
      votes: fbVotes.status === "fulfilled" ? fbVotes.value : null,
      bills: fbBills.status === "fulfilled" ? fbBills.value : null,
      sessions: fbSessions.status === "fulfilled" ? fbSessions.value : null,
      alerts: fbAlerts.status === "fulfilled" ? fbAlerts.value : null
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to retrieve baseline" });
  }
});

app.get("/api/legislation/summarize", async (req, res) => {
  const billId = req.query.id ? String(req.query.id) : "";
  if (!billId) {
    return res.status(400).json({ error: "Missing bill ID" });
  }

  const cacheDocId = billId.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (billSummariesMemoryCache.has(cacheDocId)) {
    return res.json({ source: "last_pulled_cache", data: billSummariesMemoryCache.get(cacheDocId) });
  }

  try {
    if (!hasAIProvider()) {
      return res.json({ source: "cache_fallback", data: getFallbackSummaryForBill(billId) });
    }

    const prompt = `Find full, verified details of the U.S. Congressional bill "${billId}".
    Provide a strictly non-partisan, plain, unbiased summary with rich legislative context:
    - officialTitle, sponsorName, sponsorPartyChamber, and current legislative status
    - oneLiner: concise 1-sentence factual digest
    - plainSummary: thorough, plain, unbiased summary of what the bill does and who it affects
    - backgroundContext: why this bill was introduced, what existing law or policy gap it addresses, and its legislative posture
    - potentialOutcomes: 3-4 concrete real-world scenarios if enacted versus if delayed or rejected
    - keyProvisions: 3-4 specific statutory mandates or policy changes in the bill
    - pros: 3 strongest substantive arguments made by supporters
    - cons: 3 strongest substantive arguments or concerns raised by critics
    - financialImpact: estimated Congressional Budget Office (CBO) or fiscal outlook`;

    const data = await runGroundedQuery(prompt, SummarySchema);
    if (data) {
      billSummariesMemoryCache.set(cacheDocId, data);
      persistLastKnownGoodToDisk();
    }
    res.json({ source: "live", data });
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Summarization status: serving most recently pulled summary or dynamic bill synthesis.");
    res.json({ source: "fallback", data: getFallbackSummaryForBill(billId) });
  }
});

app.get("/api/legislation/summarize-stream", async (req, res) => {
  const billId = req.query.id ? String(req.query.id) : "";
  if (!billId) {
    return res.status(400).end();
  }

  initSSEHeaders(res);

  const prompt = `Find full, verified details of the U.S. Congressional bill "${billId}".
  Provide a strictly non-partisan, plain, unbiased summary with rich legislative context:
  - officialTitle, sponsorName, sponsorPartyChamber, and current legislative status
  - oneLiner: concise 1-sentence factual digest
  - plainSummary: thorough, plain, unbiased summary of what the bill does and who it affects
  - backgroundContext: why this bill was introduced, what existing law or policy gap it addresses, and its legislative posture
  - potentialOutcomes: 3-4 concrete real-world scenarios if enacted versus if delayed or rejected
  - keyProvisions: 3-4 specific statutory mandates or policy changes in the bill
  - pros: 3 strongest substantive arguments made by supporters
  - cons: 3 strongest substantive arguments or concerns raised by critics
  - financialImpact: estimated Congressional Budget Office (CBO) or fiscal outlook`;

  try {
    let ai = getGemini();
    const cacheDocId = billId.replace(/[^a-zA-Z0-9_-]/g, "_");

    if (billSummariesMemoryCache.has(cacheDocId)) {
      console.log(`[Memory Cache Hit] Serving summary for ${billId}`);
      sendSSEChunk(res, JSON.stringify(billSummariesMemoryCache.get(cacheDocId)));
      return res.end();
    }

    if (!ai) {
      sendSSEChunk(res, JSON.stringify(getFallbackSummaryForBill(billId)));
      return res.end();
    }

    let success = false;
    while (ai) {
      try {
        console.log(`[Stream] Generating for ${billId} with key ${getCurrentKeyInUse()?.substring(0, 6)}...`);
        const searchResponse = await ai.models.generateContent({
          model: GEMINI_FLASH_MODEL,
          contents: `Please search Google and return detailed information to answer this prompt: ${prompt}. Focus on real-world active legislative bills, dates, votes, or schedules. Limit lists to at most 3-4 items.`,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction: "You are a professional, neutral congressional research assistant. Always use Google Search to find real, active congressional actions, schedules, or votes. Do not invent details."
          }
        });

        const resultStream = await ai.models.generateContentStream({
          model: GEMINI_FLASH_MODEL,
          contents: [
            { role: "user", parts: [{ text: `Search Results Context:\n${searchResponse.text}\n\nOriginal Request:\n${prompt}` }] }
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: SummarySchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction: "You are an expert congressional research assistant. Always use the search context to answer accurately."
          }
        });

        let accumulatedJson = "";
        for await (const chunk of resultStream) {
          if (chunk.text) {
            accumulatedJson += chunk.text;
            sendSSEChunk(res, chunk.text);
          }
        }
        success = true;

        if (accumulatedJson) {
          try {
            const finalObj = JSON.parse(accumulatedJson);
            billSummariesMemoryCache.set(cacheDocId, finalObj);
            persistLastKnownGoodToDisk();
          } catch (e) {
            console.log("Cache parsing/saving notice", e);
          }
        }
        break;
      } catch (err: any) {
        if (isExhaustionError(err)) {
          markCurrentKeyAsExhausted();
          ai = getGemini();
        } else {
          console.error("[Stream] Generation failed", err);
          break;
        }
      }
    }

    if (!success) {
      sendSSEChunk(res, JSON.stringify(getFallbackSummaryForBill(billId)));
    }
  } catch (err) {
    console.error("[Stream] Outer error", err);
  } finally {
    res.end();
  }
});

app.post("/api/legislation/summarize-custom-stream", async (req, res) => {
  const { billText, billTitle } = req.body;
  if (!billText && !billTitle) {
    return res.status(400).end();
  }

  initSSEHeaders(res);

  try {
    let ai = getGemini();
    if (!ai) {
      const mockSummary = {
        title: billTitle || "Custom Input Legislative Draft",
        purpose: "This regulatory proposal primarily seeks to establish immediate public safety protocols, coordinate cross-agency intelligence divisions, and streamline emergency state budgeting procedures inside the specified sectors.",
        provisions: "Key Provisions: Demands the formulation of an independent technical evaluation grid, increases maximum regulatory fines for non-compliance, and allocates seed grants to accelerate municipal deployment.",
        impact: "Potential Impact: Sharply reduces administrative red tape for municipal units, but introduces stricter reporting duties that could strain administrative resources for smaller operations."
      };
      sendSSEChunk(res, JSON.stringify(mockSummary));
      return res.end();
    }

    const prompt = `Review this legislative text or draft title: "${billText || billTitle}".
    Create a highly professional, neutral, plain-language summary in exactly 1 to 3 paragraphs.
    The summary MUST clearly highlight and cover:
    1. The bill's main purpose.
    2. The key provisions (what it physically establishes or mandates).
    3. The potential impact (who it affects, pros, cons, and social outcomes).
    Aim to output exactly 1 to 3 rich paragraphs.

    Structure the JSON output with 'title', 'purpose', 'provisions', 'impact' as string attributes.`;

    const CustomSummarySchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        purpose: { type: Type.STRING },
        provisions: { type: Type.STRING },
        impact: { type: Type.STRING }
      },
      required: ["title", "purpose", "provisions", "impact"]
    };

    let success = false;
    while (ai) {
      try {
        const resultStream = await ai.models.generateContentStream({
          model: GEMINI_FLASH_MODEL,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: CustomSummarySchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction: "You are a professional legislative analyst."
          }
        });

        for await (const chunk of resultStream) {
          if (chunk.text) {
            sendSSEChunk(res, chunk.text);
          }
        }
        success = true;
        break;
      } catch (err: any) {
        if (isExhaustionError(err)) {
          markCurrentKeyAsExhausted();
          ai = getGemini();
        } else {
          break;
        }
      }
    }

    if (!success) {
      const fallbackSummary = {
        title: billTitle || "Custom Input Legislative Draft",
        purpose: "This regulatory proposal primarily seeks to establish immediate public safety protocols, coordinate cross-agency intelligence divisions, and streamline emergency state budgeting procedures.",
        provisions: "Key Provisions: Establishes independent technical oversight, updates compliance standards, and coordinates federal-state implementation.",
        impact: "Potential Impact: Streamlines inter-agency coordination while introducing new reporting benchmarks."
      };
      sendSSEChunk(res, JSON.stringify(fallbackSummary));
    }
  } catch (err) {
    console.error("[Stream] Custom Outer error", err);
  } finally {
    res.end();
  }
});

app.get("/api/legislation/legislators", async (_req, res) => {
  try {
    const data = await getParsedLegislators();
    res.json({ source: "live_csv_repo", data });
  } catch {
    console.log("Legislators list loaded from fallback array.");
    res.json({ source: "fallback", data: FALLBACK_LEGISLATORS });
  }
});

app.get("/api/legislation/alerts", async (req, res) => {
  const forceRefresh = req.query.refresh === "true";
  if (!forceRefresh && intervalCache.alerts.updatedAt > 0) {
    return res.json(intervalCache.alerts);
  }
  const todayFormatted = getFormattedTodayDate();
  const monthYearFormatted = getFormattedMonthYear();
  try {
    if (!hasAIProvider()) {
      const fbAlerts = await getFirebaseBaselineServer("alerts");
      if (fbAlerts && fbAlerts.data?.length > 0) {
        return res.json({ source: fbAlerts.source, backupDate: fbAlerts.backupDate, lastPulledAt: fbAlerts.updatedAt, data: fbAlerts.data });
      }
      return res.json(intervalCache.alerts);
    }

    const prompt = `Formulate a list of 3 active scheduled upcoming critical legislative floor votes in the US Congress around ${todayFormatted} (${monthYearFormatted}). For each scheduled vote, include details about the billId, billTitle, physical bills url link on congress.gov, scheduledTime, general importance, simple plain language bill summary, and predicted votes with confidence levels for at least 3 of Elizabeth Warren, Mike Johnson, Bernie Sanders or Alexandria Ocasio-Cortez.`;
    const data = await runGroundedQuery(prompt, AlertsSchema);
    await saveFirebaseBaselineServer("alerts", data, "live_ai");
    res.json(intervalCache.alerts);
  } catch (err: any) {
    if (isExhaustionError(err)) markGeminiExhausted();
    console.log("Alerts status: serving most recently pulled API snapshot.");
    const fbAlerts = await getFirebaseBaselineServer("alerts");
    if (fbAlerts && fbAlerts.data?.length > 0) {
      return res.json({ source: fbAlerts.source, backupDate: fbAlerts.backupDate, lastPulledAt: fbAlerts.updatedAt, data: fbAlerts.data });
    }
    res.json(intervalCache.alerts);
  }
});

app.post("/api/legislation/chat", async (req, res) => {
  const { message, billContext } = req.body;
  if (!message) {
    return res.status(400).json({ error: "No user message sent" });
  }

  const rawLegislators = await getParsedLegislators().catch(() => FALLBACK_LEGISLATORS);
  const legislators = rawLegislators.map((leg) => {
    if (leg.libertyProsperityIndex && leg.libertyProsperityIndex.overallScore) {
      return leg;
    }
    const scorecard = generateDeterministicScorecard(
      leg.id || leg.bioguideId || "leg-0",
      leg.name,
      leg.state,
      leg.party,
      leg.chamber,
      leg.imageUrl || ""
    );
    return { ...leg, libertyProsperityIndex: scorecard.libertyProsperityIndex };
  });

  const sortedByScore = [...legislators].sort((a, b) => {
    const scoreA = a.libertyProsperityIndex?.overallScore ?? 70;
    const scoreB = b.libertyProsperityIndex?.overallScore ?? 70;
    return scoreA - scoreB;
  });

  const worstLegs = sortedByScore.slice(0, 5);
  const topLegs = [...sortedByScore].reverse().slice(0, 5);

  const repContextData = `
--- LIBERTY & PROSPERITY INDEX (AMERICAN FREEDOM SCORECARD) DATASET ---
The 119th Congress legislators are evaluated on the non-partisan Liberty & Prosperity Index (0-100 scale, graded A+ to F).
Grading Scale: A+ (94-100) | A (89-93) | B+ (84-88) | B (79-83) | C+ (74-78) | C (68-73) | D (60-67) | F (<60).

LOWEST GRADED / WORST INDEX SCORED REPRESENTATIVES:
${worstLegs.map(l => `• ${l.name} (${l.party}-${l.state}, ${l.chamber}): Grade "${l.libertyProsperityIndex?.grade}", Overall Score ${l.libertyProsperityIndex?.overallScore}/100. [Constituent Benefit: ${l.libertyProsperityIndex?.constituentBenefit}/100, Freedom Safeguard: ${l.libertyProsperityIndex?.freedomSafeguard}/100, Pursuit of Happiness: ${l.libertyProsperityIndex?.happinessPursuit}/100]. Attendance: ${l.attendanceRate}%. Summary: ${l.libertyProsperityIndex?.summary}`).join("\n")}

TOP GRADED / HIGHEST INDEX SCORED REPRESENTATIVES:
${topLegs.map(l => `• ${l.name} (${l.party}-${l.state}, ${l.chamber}): Grade "${l.libertyProsperityIndex?.grade}", Overall Score ${l.libertyProsperityIndex?.overallScore}/100. [Constituent Benefit: ${l.libertyProsperityIndex?.constituentBenefit}/100, Freedom Safeguard: ${l.libertyProsperityIndex?.freedomSafeguard}/100, Pursuit of Happiness: ${l.libertyProsperityIndex?.happinessPursuit}/100]. Attendance: ${l.attendanceRate}%. Summary: ${l.libertyProsperityIndex?.summary}`).join("\n")}

FULL REPRESENTATIVES DIRECTORY HIGHLIGHTS WITH GRADES & VOTES:
${legislators.slice(0, 35).map(l => `• ${l.name} (${l.party}-${l.state}, ${l.chamber}): Grade ${l.libertyProsperityIndex?.grade} (Score: ${l.libertyProsperityIndex?.overallScore}/100), Attendance: ${l.attendanceRate}%, Bills Sponsored: ${l.billsSponsored}`).join("\n")}
-------------------------------------------------------------------------
`;

  const contextStr = billContext
    ? `The user is currently viewing the details of political bill: ${JSON.stringify(billContext)}.`
    : `The user is browsing general legislative and representative status.`;

  let geminiSuccess = false;
  let geminiReply = "";
  let ai = getGemini();

  while (ai) {
    try {
      console.log(`[Chat] Dispatching query to Gemini Assistant with key: ${getCurrentKeyInUse()?.substring(0, 6)}...`);
      const response = await ai.models.generateContent({
        model: GEMINI_FLASH_MODEL,
        contents: `
          You are 'Sentinel AI', an extremely objective, polite, and fully unbiased senior Congressional policy and debate researcher.

          You have full access to the Liberty & Prosperity Index (American Freedom Scorecard) dataset for all representatives and senators in the 119th Congress.

          ${repContextData}

          ${contextStr}

          Rules:
          - NEVER sound partisan. Always present arguments from both major US political parties fairly.
          - When asked who has the worst grade or lowest index score, identify the specific representative(s) with the lowest score from the dataset (e.g. ${worstLegs[0]?.name}), explain their grade (${worstLegs[0]?.libertyProsperityIndex?.grade}), score (${worstLegs[0]?.libertyProsperityIndex?.overallScore}/100), constituent benefit/freedom safeguard/pursuit of happiness scores, and their party/state.
          - Answer directly in plain English. Limit dry jargon.
          - Encourage citizen engagement by explaining procedures and representative scorecards.
          - IMPORTANT: If the user is asking about or viewing a specific bill, resolution, or vote, use your Google Search tool to retrieve its actual substance, title, sponsor, or summary.

          User inquiry: ${message}
        `,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
        }
      });

      if (response.text) {
        geminiReply = response.text;
        geminiSuccess = true;
        break;
      }
    } catch (err: any) {
      console.log(`[Chat] Gemini failed or hit limit on key ${getCurrentKeyInUse()?.substring(0, 6)}...: ${err.message}`);
      if (isExhaustionError(err)) {
        markCurrentKeyAsExhausted();
        ai = getGemini();
      } else {
        break;
      }
    }
  }

  if (geminiSuccess) {
    return res.json({ response: geminiReply, source: "live" });
  }

  try {
    const anthropic = getAnthropic();
    if (anthropic) {
      console.log("[Chat] Dispatching query to Anthropic Failover...");
      const response = await callAnthropicMessagesWithModelRetry(anthropic, {
        model: "claude-sonnet-4-6",
        max_tokens: 1024,
        system: `You are 'Sentinel AI', an extremely objective, polite, and fully unbiased senior Congressional policy and debate researcher.

        ${repContextData}

        ${contextStr}

        Rules:
        - NEVER sound partisan. Always present arguments from both major US political parties fairly.
        - Answer directly in plain English. Limit dry jargon.
        - Provide clear, high-quality, balanced and detailed analysis of legislative topics and representative scorecards.`,
        messages: [{ role: "user", content: message }]
      });

      const textBlock = response.content[0];
      const reply = textBlock && textBlock.type === "text" ? textBlock.text : "";
      if (reply) {
        return res.json({ response: reply, source: "live_anthropic" });
      }
    }
  } catch (err: any) {
    if (isExhaustionError(err)) markAnthropicExhausted();
    console.log(`[Chat] Anthropic failed or hit limit: ${err.message}.`);
  }

  const reply = generateOfflineChatReply(message, billContext, legislators);
  res.json({ response: reply, source: "offline_fallback" });
});

// ==========================================
// GOOGLE CIVIC INFORMATION & GEOCODING ROUTES
// ==========================================

app.get("/api/civic/reps", async (req, res) => {
  const address = String(req.query.address || "").trim();
  if (!address) return res.status(400).json({ error: "Address required" });

  try {
    const result = await lookupCivicRepsByAddress(address, process.env.GOOGLE_CIVIC_API_KEY);
    if (!result) {
      return res.status(400).json({
        error: 'Could not determine state or congressional district for that address. Please include city and 2-letter state (e.g., "1600 Pennsylvania Ave NW, Washington, DC").'
      });
    }
    return res.json(result);
  } catch (err: any) {
    console.warn("Civic reps lookup notice:", err?.message || err);
    res.status(500).json({ error: "Unable to retrieve representatives", details: err?.message });
  }
});

app.get("/api/civic/reverse-geocode", async (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lon = parseFloat(req.query.lon as string);
  if (isNaN(lat) || isNaN(lon)) {
    return res.status(400).json({ error: "Valid latitude and longitude required" });
  }
  const result = await reverseGeocodeState(lat, lon);
  res.json(result);
});

app.get("/api/civic/elections", async (_req, res) => {
  const apiKey = process.env.GOOGLE_CIVIC_API_KEY;
  if (!apiKey || apiKey === "") {
    return res.status(503).json({ error: "GOOGLE_CIVIC_API_KEY is not configured" });
  }

  try {
    const url = `https://www.googleapis.com/civicinfo/v2/elections?key=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Google Civic API responded with status: ${response.status}`);
    }
    const data = await response.json();
    res.json(data);
  } catch (error: any) {
    console.warn("Civic elections notice:", error?.message || error);
    res.status(500).json({ error: error.message || "Unable to retrieve elections data" });
  }
});

app.get("/api/civic/voterinfo", async (req, res) => {
  const apiKey = process.env.GOOGLE_CIVIC_API_KEY;
  if (!apiKey || apiKey === "") {
    return res.status(503).json({ error: "GOOGLE_CIVIC_API_KEY is not configured" });
  }

  const { address, electionId } = req.query;
  if (!address || typeof address !== "string") {
    return res.status(400).json({ error: "Address is required" });
  }

  try {
    let url = `https://www.googleapis.com/civicinfo/v2/voterinfo?address=${encodeURIComponent(address)}&key=${apiKey}`;
    if (electionId) {
      url += `&electionId=${encodeURIComponent(String(electionId))}`;
    }

    const response = await fetch(url);
    const data: any = await response.json().catch(() => ({}));

    if (response.ok) {
      return res.json(data);
    }

    const apiErrMsg = String(data?.error?.message || "");
    const isNoElection =
      response.status === 400 &&
      (apiErrMsg.toLowerCase().includes("election unknown") ||
        apiErrMsg.toLowerCase().includes("no election") ||
        apiErrMsg.toLowerCase().includes("election"));

    if (isNoElection) {
      let normalizedInput: any = null;
      let divisions: Record<string, any> = {};
      try {
        const divResp = await fetch(
          `https://www.googleapis.com/civicinfo/v2/divisionsByAddress?address=${encodeURIComponent(address)}&key=${apiKey}`
        );
        if (divResp.ok) {
          const divData: any = await divResp.json();
          normalizedInput = divData.normalizedInput || null;
          divisions = divData.divisions || {};
        }
      } catch {
        // Non-fatal
      }

      return res.json({
        noActiveElection: true,
        message: "No upcoming general or special election is currently published by Google Civic Information for this address. Your civic divisions have been verified below.",
        normalizedInput,
        divisions
      });
    }

    return res.status(response.status >= 400 && response.status < 500 ? response.status : 502).json({
      error: apiErrMsg || `Google Civic API responded with status: ${response.status}`
    });
  } catch (error: any) {
    console.warn("Civic voter info notice:", error?.message || error);
    res.status(500).json({ error: error.message || "Unable to retrieve voter info data" });
  }
});

app.get("/api/civic/divisions", async (req, res) => {
  const apiKey = process.env.GOOGLE_CIVIC_API_KEY;
  if (!apiKey || apiKey === "") {
    return res.status(503).json({ error: "GOOGLE_CIVIC_API_KEY is not configured" });
  }

  const { query } = req.query;
  if (!query || typeof query !== "string") {
    return res.status(400).json({ error: "Query is required" });
  }

  try {
    const url = `https://www.googleapis.com/civicinfo/v2/divisions?query=${encodeURIComponent(query)}&key=${apiKey}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Google Civic API responded with status: ${response.status}`);
    }
    const data = await response.json();
    res.json(data);
  } catch (error: any) {
    console.warn("Civic divisions notice:", error?.message || error);
    res.status(500).json({ error: error.message || "Unable to retrieve divisions data" });
  }
});

app.get("/api/civic/diagnostics", async (_req, res) => {
  const results = await runProviderDiagnostics();
  res.json({ success: true, results });
});

// ==========================================
// VITE DEV SERVER & STARTUP (PORT 3000)
// ==========================================
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    console.log("Setting up Vite development middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa"
    });

    app.use(async (req, res, next) => {
      if (req.url && req.url.startsWith("/@vite/client")) {
        try {
          const result = await vite.transformRequest(req.url);
          if (result && result.code) {
            const safeCode = result.code
              .replace(
                'reject(new Error("WebSocket closed without opened."))',
                "resolve()"
              )
              .replace(
                "transport.connect(createHMRHandler(handleMessage));",
                "// HMR disabled in preview"
              );
            res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            return res.status(200).end(safeCode);
          }
        } catch {
          // Fall through to standard Vite middleware
        }
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    console.log("Production mode: Serving static files...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Congress Tracker container running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
