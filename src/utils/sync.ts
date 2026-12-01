import { FOOD_CATEGORIES, MEAL_TIMES } from '../data/foods';
import type { LogEntry, MealTime, SheetSyncRow, UserAccount } from '../types';
import { getMacroTargets, loadAdminGasWebAppUrl } from './storage';

// Optional hardcoded fallback URL Webhook Google Apps Script milik pemilik web
export const OWNER_SHEET_WEBHOOK_URL = 'MASUKKAN_URL_APPS_SCRIPT_DISINI';

const SYNC_EVENTS_QUEUE_KEY = 'takar_gas_event_queue_v2';

export type GasSyncPayload =
  | {
      action: 'upsert_meals';
      sheet: 'Log_Kalori';
      userEmail: string;
      userName: string;
      rows: (SheetSyncRow & { Entry_ID: string; Email_User: string })[];
    }
  | {
      action: 'update_meal';
      sheet: 'Log_Kalori';
      entryId: string;
      userEmail: string;
      userName: string;
      dateKey: string;
      mealTimeLabel?: string;
      portionText?: string;
      calories?: number;
      protein?: number;
      carbs?: number;
      fat?: number;
    }
  | {
      action: 'delete_meal';
      sheet: 'Log_Kalori';
      entryIds: string[];
      userEmail: string;
    }
  | {
      action: 'upsert_hydration';
      sheet: 'Log_Hidrasi';
      timestamp: string;
      userEmail: string;
      userName: string;
      dateKey: string;
      glasses: number;
      ml: number;
    }
  | {
      action: 'upsert_profile';
      sheet: 'Profil_Target';
      timestamp: string;
      userEmail: string;
      userName: string;
      targetCalories: number;
      targetCarbs: number;
      targetProtein: number;
      targetFat: number;
      mealReminderEnabled: boolean;
    };

export function getActiveGasWebhookUrl(): string {
  const adminUrl = loadAdminGasWebAppUrl();
  if (adminUrl.startsWith('https://') || adminUrl.startsWith('http://')) {
    return adminUrl;
  }
  const fallback = OWNER_SHEET_WEBHOOK_URL.trim();
  if (
    fallback.length > 0 &&
    fallback !== 'MASUKKAN_URL_APPS_SCRIPT_DISINI' &&
    (fallback.startsWith('https://') || fallback.startsWith('http://'))
  ) {
    return fallback;
  }
  return '';
}

function loadEventQueue(): GasSyncPayload[] {
  try {
    const raw = localStorage.getItem(SYNC_EVENTS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEventQueue(queue: GasSyncPayload[]): void {
  try {
    localStorage.setItem(SYNC_EVENTS_QUEUE_KEY, JSON.stringify(queue.slice(-100)));
  } catch {
    // Silent fallback
  }
}

function mapCategoryLabel(categoryId: LogEntry['category']): string {
  return FOOD_CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

export function mapMealLabel(mealId: MealTime): string {
  return MEAL_TIMES.find((m) => m.id === mealId)?.label ?? mealId;
}

export function buildSheetRows(
  userName: string,
  dateKey: string,
  entries: LogEntry[]
): SheetSyncRow[] {
  return entries.map((entry) => ({
    Timestamp: entry.loggedAt,
    Nama_User: userName,
    Tanggal: dateKey,
    Sesi_Makan: mapMealLabel(entry.mealTime),
    Nama_Menu: entry.name,
    Kategori: mapCategoryLabel(entry.category),
    Porsi: `${entry.multiplier}x (${entry.portion})`,
    Kalori: Math.round(entry.calories),
    Protein: Number(entry.protein.toFixed(1)),
    Karbohidrat: Number(entry.carbs.toFixed(1)),
    Lemak: Number(entry.fat.toFixed(1)),
  }));
}

async function postEventToGas(payload: GasSyncPayload): Promise<boolean> {
  // 1. If running directly inside Google Apps Script HTML Service
  const win = window as Window & {
    google?: {
      script?: {
        run?: {
          handleSyncEvent?: (p: GasSyncPayload) => void;
        };
      };
    };
  };
  if (typeof win.google?.script?.run?.handleSyncEvent === 'function') {
    try {
      win.google.script.run.handleSyncEvent(payload);
      return true;
    } catch {
      // fall through to HTTP webhook
    }
  }

  // 2. HTTP Web App webhook configured by Admin
  const url = getActiveGasWebhookUrl();
  if (!url) return false;

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    return true;
  } catch {
    return false;
  }
}

function enqueueAndSend(payload: GasSyncPayload): void {
  const queue = loadEventQueue();
  queue.push(payload);
  saveEventQueue(queue);
  void flushSyncQueueSilently();
}

/**
 * Auto-sync newly added meals to Google Sheets (`Log_Kalori`).
 */
export function syncEntriesInBackground(
  user: UserAccount,
  dateKey: string,
  entries: LogEntry[]
): void {
  if (entries.length === 0) return;

  const rows = entries.map((entry) => ({
    Entry_ID: entry.id,
    Timestamp: entry.loggedAt,
    Nama_User: user.name,
    Email_User: user.email || '',
    Tanggal: dateKey,
    Sesi_Makan: mapMealLabel(entry.mealTime),
    Nama_Menu: entry.name,
    Kategori: mapCategoryLabel(entry.category),
    Porsi: `${entry.multiplier}x (${entry.portion})`,
    Kalori: Math.round(entry.calories),
    Protein: Number(entry.protein.toFixed(1)),
    Karbohidrat: Number(entry.carbs.toFixed(1)),
    Lemak: Number(entry.fat.toFixed(1)),
  }));

  enqueueAndSend({
    action: 'upsert_meals',
    sheet: 'Log_Kalori',
    userEmail: user.email || '',
    userName: user.name,
    rows,
  });
}

/**
 * Auto-sync updated meal portion or meal time to Google Sheets (`Log_Kalori`).
 */
export function syncMealUpdateInBackground(
  user: UserAccount,
  dateKey: string,
  entry: LogEntry
): void {
  enqueueAndSend({
    action: 'update_meal',
    sheet: 'Log_Kalori',
    entryId: entry.id,
    userEmail: user.email || '',
    userName: user.name,
    dateKey,
    mealTimeLabel: mapMealLabel(entry.mealTime),
    portionText: `${entry.multiplier}x (${entry.portion})`,
    calories: Math.round(entry.calories),
    protein: Number(entry.protein.toFixed(1)),
    carbs: Number(entry.carbs.toFixed(1)),
    fat: Number(entry.fat.toFixed(1)),
  });
}

/**
 * Auto-sync deleted meal IDs to Google Sheets (`Log_Kalori`).
 */
export function syncMealDeleteInBackground(
  user: UserAccount,
  entryIds: string[]
): void {
  if (entryIds.length === 0) return;
  enqueueAndSend({
    action: 'delete_meal',
    sheet: 'Log_Kalori',
    entryIds,
    userEmail: user.email || '',
  });
}

/**
 * Auto-sync daily hydration update to Google Sheets (`Log_Hidrasi`).
 */
export function syncHydrationInBackground(
  user: UserAccount,
  dateKey: string,
  glasses: number
): void {
  enqueueAndSend({
    action: 'upsert_hydration',
    sheet: 'Log_Hidrasi',
    timestamp: new Date().toISOString(),
    userEmail: user.email || '',
    userName: user.name,
    dateKey,
    glasses,
    ml: glasses * 250,
  });
}

/**
 * Auto-sync target calorie & macro profile update to Google Sheets (`Profil_Target`).
 */
export function syncProfileTargetInBackground(
  user: UserAccount,
  targetCalories: number,
  mealReminderEnabled: boolean
): void {
  const macros = getMacroTargets(targetCalories);
  enqueueAndSend({
    action: 'upsert_profile',
    sheet: 'Profil_Target',
    timestamp: new Date().toISOString(),
    userEmail: user.email || '',
    userName: user.name,
    targetCalories,
    targetCarbs: macros.carbs,
    targetProtein: macros.protein,
    targetFat: macros.fat,
    mealReminderEnabled,
  });
}

/**
 * Silently flushes all queued auto-sync events to the configured Apps Script Web App.
 */
export async function flushSyncQueueSilently(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const hasUrl = Boolean(getActiveGasWebhookUrl());
  const hasGasHost = Boolean(
    (window as Window & { google?: { script?: { run?: unknown } } }).google?.script?.run
  );
  if (!hasUrl && !hasGasHost) return;

  const queue = loadEventQueue();
  if (queue.length === 0) return;

  const remaining: GasSyncPayload[] = [];
  for (const ev of queue) {
    const ok = await postEventToGas(ev);
    if (!ok) {
      remaining.push(ev);
    }
  }
  saveEventQueue(remaining);
}
