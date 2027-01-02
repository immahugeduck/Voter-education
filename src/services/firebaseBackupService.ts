import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";

export interface BaselineRecord<T = any> {
  dataType: "bills" | "votes" | "accomplishments" | "sessions" | "alerts";
  backupDate: string;
  updatedAt: string;
  itemsCount: number;
  source: string;
  data: T[];
}

export interface DailyBackupSummary {
  backupId: string;
  backupDate: string;
  createdAt: string;
  triggeredBy: string;
  billsCount: number;
  votesCount: number;
  sessionsCount?: number;
  alertsCount?: number;
  status: string;
  summary?: string;
}

export interface BaselineStatus {
  status: string;
  lastBackupDate: string;
  lastBackupTime: string;
  billsCount: number;
  votesCount: number;
  sessionsCount: number;
  hasDailyBackup: boolean;
  source: string;
}

function isStaleBaselineSnapshot(items: any, timestampHint?: string): boolean {
  if (!items) return false;
  try {
    const raw = JSON.stringify(items);
    if (
      raw.includes("2026-05-16") ||
      raw.includes("2026-06-12") ||
      raw.includes("2026-06-03") ||
      raw.includes("July 9, 2026")
    ) {
      return true;
    }
    if (timestampHint) {
      const parsed = Date.parse(timestampHint);
      if (!Number.isNaN(parsed) && Date.now() - parsed > 60 * 24 * 60 * 60 * 1000) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Retrieves the most recently pulled API data from Firebase Firestore (public get) or localStorage.
 * Automatically rejects outdated static fixtures.
 */
export async function getFirebaseBaseline<T = any>(
  dataType: "bills" | "votes" | "accomplishments" | "sessions" | "alerts"
): Promise<T[] | null> {
  let localData: T[] | null = null;
  let localUpdatedAt = "";
  try {
    const saved = localStorage.getItem(`baseline_${dataType}`);
    const metaRaw = localStorage.getItem(`baseline_${dataType}_meta`);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (metaRaw) {
        const meta = JSON.parse(metaRaw);
        localUpdatedAt = meta?.updatedAt || meta?.backupDate || "";
      }
      if (Array.isArray(parsed) && parsed.length > 0 && !isStaleBaselineSnapshot(parsed, localUpdatedAt)) {
        localData = parsed;
      } else if (isStaleBaselineSnapshot(parsed, localUpdatedAt)) {
        localStorage.removeItem(`baseline_${dataType}`);
        localStorage.removeItem(`baseline_${dataType}_meta`);
        localUpdatedAt = "";
      }
    }
  } catch {
    // Ignore localStorage parse errors
  }

  try {
    const snap = await getDoc(doc(db, "baseline_data", dataType));
    if (snap.exists()) {
      const record = snap.data() as BaselineRecord<T>;
      if (
        Array.isArray(record.data) &&
        record.data.length > 0 &&
        !isStaleBaselineSnapshot(record.data, record.updatedAt || record.backupDate)
      ) {
        if (localData && localUpdatedAt && record.updatedAt && localUpdatedAt > record.updatedAt) {
          return localData;
        }

        try {
          localStorage.setItem(`baseline_${dataType}`, JSON.stringify(record.data));
          localStorage.setItem(
            `baseline_${dataType}_meta`,
            JSON.stringify({
              backupDate: record.backupDate,
              updatedAt: record.updatedAt,
              source: record.source
            })
          );
        } catch {
          // Ignore localStorage errors
        }

        fetch("/api/legislation/baseline/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dataType,
            items: record.data,
            source: record.source || "firestore_baseline"
          })
        }).catch(() => {});

        return record.data;
      }
    }
  } catch (err: any) {
    console.warn(`[Firebase Baseline] Notice reading ${dataType} baseline:`, err?.message || err);
  }

  return localData;
}

/**
 * Saves the most recently pulled API data to localStorage, server disk cache,
 * and Cloud Firestore (only when a verified user is signed in; falls back gracefully otherwise).
 */
export async function saveFirebaseBaseline(
  dataType: "bills" | "votes" | "accomplishments" | "sessions" | "alerts",
  items: any[],
  source: string = "client_sync"
): Promise<boolean> {
  if (!items || items.length === 0 || isStaleBaselineSnapshot(items)) return false;

  const todayStr = new Date().toISOString().split("T")[0];
  const nowIso = new Date().toISOString();
  const bounded = items.slice(0, 50);
  const safeSource = String(source || "client_sync").slice(0, 128);

  // 1. Always save immediately to localStorage so client fallback is instant
  try {
    localStorage.setItem(`baseline_${dataType}`, JSON.stringify(bounded));
    localStorage.setItem(
      `baseline_${dataType}_meta`,
      JSON.stringify({
        backupDate: todayStr,
        updatedAt: nowIso,
        source: safeSource
      })
    );
  } catch {
    // Ignore localStorage errors
  }

  // 2. Sync with server disk cache in background
  fetch("/api/legislation/baseline/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dataType, items: bounded, source: safeSource })
  }).catch(() => {});

  // 3. Persist to Firestore baseline_data ONLY when a verified user is signed in
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return false;
  }

  try {
    const record: BaselineRecord = {
      dataType,
      backupDate: todayStr,
      updatedAt: nowIso,
      itemsCount: bounded.length,
      source: safeSource,
      data: bounded
    };

    await setDoc(doc(db, "baseline_data", dataType), record, { merge: true });
    return true;
  } catch (err: any) {
    console.warn(`[Firebase Baseline] Notice saving ${dataType} baseline:`, err?.message || err);
    return false;
  }
}

export function saveLastPulledLocalSnapshot(key: string, data: any): void {
  try {
    if (!data || isStaleBaselineSnapshot(data)) return;
    localStorage.setItem(
      `last_pulled_${key}`,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        data
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getLastPulledLocalSnapshot<T = any>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`last_pulled_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.data && !isStaleBaselineSnapshot(parsed.data, parsed.updatedAt)) {
      return parsed.data as T;
    }
    localStorage.removeItem(`last_pulled_${key}`);
  } catch {
    // Ignore parse errors
  }
  return null;
}

export async function getLatestDailyBackup(): Promise<DailyBackupSummary | null> {
  try {
    const snap = await getDoc(doc(db, "daily_backups", "latest"));
    if (snap.exists()) {
      return snap.data() as DailyBackupSummary;
    }
  } catch (err: any) {
    console.warn("[Firebase Backup] Notice fetching latest backup summary:", err?.message || err);
  }
  return null;
}

export async function fetchBaselineStatus(): Promise<BaselineStatus | null> {
  try {
    const res = await fetch("/api/legislation/baseline/status");
    if (!res.ok) return null;
    const json = await res.json();
    return json;
  } catch (err: any) {
    console.warn("[Baseline Status] Notice fetching baseline status:", err?.message || err);
    return null;
  }
}

/**
 * Triggers a daily backup on the server disk cache, and if a verified user is signed in,
 * persists the DailyBackup snapshot to Firestore /daily_backups/{date} and /daily_backups/latest.
 */
export async function triggerDailyBackup(): Promise<{ success: boolean; message: string; summary?: DailyBackupSummary; cloudSynced?: boolean }> {
  try {
    const res = await fetch("/api/legislation/baseline/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    const json = await res.json();
    if (!json.success) {
      return { success: false, message: json.error || json.message || "Failed to trigger daily backup" };
    }

    const backup: DailyBackupSummary | undefined = json.backup;
    const currentUser = auth.currentUser;
    let cloudSynced = false;

    if (backup && currentUser && currentUser.emailVerified) {
      try {
        const sanitizedBackup: DailyBackupSummary = {
          backupId: String(backup.backupId || backup.backupDate).slice(0, 64),
          backupDate: String(backup.backupDate).slice(0, 32),
          createdAt: String(backup.createdAt || new Date().toISOString()).slice(0, 64),
          triggeredBy: String(currentUser.email || backup.triggeredBy || "authenticated_user").slice(0, 128),
          billsCount: Math.max(0, Math.min(1000, Number(backup.billsCount) || 0)),
          votesCount: Math.max(0, Math.min(1000, Number(backup.votesCount) || 0)),
          sessionsCount: Math.max(0, Math.min(1000, Number(backup.sessionsCount) || 0)),
          alertsCount: Math.max(0, Math.min(1000, Number(backup.alertsCount) || 0)),
          status: String(backup.status || "completed").slice(0, 32),
          summary: String(backup.summary || "Daily legislative baseline backup completed.").slice(0, 512)
        };
        const safeDocId = sanitizedBackup.backupId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
        await setDoc(doc(db, "daily_backups", safeDocId), sanitizedBackup, { merge: true });
        await setDoc(doc(db, "daily_backups", "latest"), { ...sanitizedBackup, backupId: "latest" }, { merge: true });
        cloudSynced = true;
      } catch (err: any) {
        console.warn("[Trigger Backup] Firestore cloud sync notice:", err?.message || err);
      }
    }

    return {
      success: true,
      cloudSynced,
      message: cloudSynced
        ? "Daily backup synced to Cloud Firestore and local archive."
        : "Daily backup saved to local server archive (sign in to sync snapshots to Cloud Firestore).",
      summary: backup
    };
  } catch (err: any) {
    console.warn("[Trigger Backup] Notice triggering backup:", err?.message || err);
    return { success: false, message: err?.message || "Failed to trigger daily backup" };
  }
}
