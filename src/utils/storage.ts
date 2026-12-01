import { DEFAULT_FAVORITE_FOOD_IDS } from '../data/foods';
import type {
  DailyHydrationMap,
  DailyLogsMap,
  FoodItem,
  LogEntry,
  MacroTotals,
  TdeeProfile,
  UserAccount,
  WeightEntry,
} from '../types';

const ACCOUNTS_KEY = 'takar_accounts_v2';
const ACTIVE_USER_KEY = 'takar_active_user_v2';
const ACTIVE_SESSION_KEY = 'takar_active_session_v3';
const CUSTOM_FOODS_KEY = 'takar_custom_foods_v2';
const ADMIN_GAS_URL_KEY = 'takar_admin_gas_webapp_url_v1';
const ADMIN_SHEET_URL_KEY = 'takar_admin_google_sheet_url_v1';

export const DEFAULT_TARGET_CALORIES = 2000;

export const DEFAULT_TDEE_PROFILE: TdeeProfile = {
  gender: 'male',
  age: 26,
  weightKg: 65,
  heightCm: 170,
  activityLevel: 1.55,
  goal: 'maintain',
};

function logsKeyFor(userId: string): string {
  return `takar_logs_${userId}_v2`;
}

function targetKeyFor(userId: string): string {
  return `takar_target_${userId}_v2`;
}

function favoritesKeyFor(userId: string): string {
  return `takar_favorites_${userId}_v1`;
}

function tdeeKeyFor(userId: string): string {
  return `takar_tdee_${userId}_v1`;
}

export function extractFirstName(fullName?: string | null, email?: string | null): string {
  const cleaned = (fullName || '').trim();
  if (cleaned.length > 0) {
    return cleaned.split(/\s+/)[0];
  }
  if (email && email.includes('@')) {
    return email.split('@')[0];
  }
  return 'Pengguna';
}

export function hashPin(pin: string): string {
  let h = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function normalizeUserId(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'pengguna'
  );
}

export function loadSavedAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAccountList(accounts: UserAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveActiveUserSession(account: UserAccount | null): void {
  try {
    if (!account) {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      localStorage.removeItem(ACTIVE_USER_KEY);
    } else {
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(account));
      localStorage.setItem(ACTIVE_USER_KEY, account.id);
    }
  } catch {
    // Ignore
  }
}

export function loadActiveUser(): UserAccount | null {
  try {
    const sessionRaw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw) as UserAccount;
      if (parsed && typeof parsed.id === 'string' && typeof parsed.name === 'string') {
        return parsed;
      }
    }
    const activeId = localStorage.getItem(ACTIVE_USER_KEY);
    if (!activeId) return null;
    const accounts = loadSavedAccounts();
    return accounts.find((a) => a.id === activeId) ?? null;
  } catch {
    return null;
  }
}

export function saveActiveUserId(userId: string | null): void {
  try {
    if (!userId) {
      localStorage.removeItem(ACTIVE_USER_KEY);
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    } else {
      localStorage.setItem(ACTIVE_USER_KEY, userId);
    }
  } catch {
    // Ignore
  }
}

export function loadAdminGasWebAppUrl(): string {
  try {
    return (localStorage.getItem(ADMIN_GAS_URL_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveAdminGasWebAppUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(ADMIN_GAS_URL_KEY);
    } else {
      localStorage.setItem(ADMIN_GAS_URL_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}

export function loadAdminGoogleSheetUrl(): string {
  try {
    return (localStorage.getItem(ADMIN_SHEET_URL_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveAdminGoogleSheetUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(ADMIN_SHEET_URL_KEY);
    } else {
      localStorage.setItem(ADMIN_SHEET_URL_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}

export function loadFavoriteFoodIdsForUser(userId: string): string[] {
  try {
    const raw = localStorage.getItem(favoritesKeyFor(userId));
    if (!raw) return DEFAULT_FAVORITE_FOOD_IDS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : DEFAULT_FAVORITE_FOOD_IDS;
  } catch {
    return DEFAULT_FAVORITE_FOOD_IDS;
  }
}

export function saveFavoriteFoodIdsForUser(userId: string, ids: string[]): void {
  try {
    localStorage.setItem(favoritesKeyFor(userId), JSON.stringify(ids));
  } catch {
    // Ignore
  }
}

export function loadTdeeProfileForUser(userId: string): TdeeProfile {
  try {
    const raw = localStorage.getItem(tdeeKeyFor(userId));
    if (!raw) return DEFAULT_TDEE_PROFILE;
    const parsed = JSON.parse(raw) as Partial<TdeeProfile>;
    return {
      gender: parsed.gender === 'female' ? 'female' : 'male',
      age: Number.isFinite(parsed.age) ? Number(parsed.age) : DEFAULT_TDEE_PROFILE.age,
      weightKg: Number.isFinite(parsed.weightKg) ? Number(parsed.weightKg) : DEFAULT_TDEE_PROFILE.weightKg,
      heightCm: Number.isFinite(parsed.heightCm) ? Number(parsed.heightCm) : DEFAULT_TDEE_PROFILE.heightCm,
      activityLevel:
        parsed.activityLevel === 1.2 ||
        parsed.activityLevel === 1.375 ||
        parsed.activityLevel === 1.55 ||
        parsed.activityLevel === 1.725 ||
        parsed.activityLevel === 1.9
          ? parsed.activityLevel
          : DEFAULT_TDEE_PROFILE.activityLevel,
      goal:
        parsed.goal === 'cut' || parsed.goal === 'bulk' || parsed.goal === 'maintain'
          ? parsed.goal
          : DEFAULT_TDEE_PROFILE.goal,
    };
  } catch {
    return DEFAULT_TDEE_PROFILE;
  }
}

export function saveTdeeProfileForUser(userId: string, profile: TdeeProfile): void {
  try {
    localStorage.setItem(tdeeKeyFor(userId), JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadCustomFoods(): FoodItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FOODS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomFoods(foods: FoodItem[]): void {
  try {
    localStorage.setItem(CUSTOM_FOODS_KEY, JSON.stringify(foods));
  } catch {
    // Ignore
  }
}

export function getDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLastNDaysKeys(days: number = 7): string[] {
  const keys: string[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    keys.push(getDateKey(d));
  }
  return keys;
}

const DAY_NAMES_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatIndonesianDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const todayKey = getDateKey(new Date());
  if (dateKey === todayKey) {
    return `Hari Ini, ${d} ${MONTH_NAMES_SHORT[m - 1]}`;
  }
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey === getDateKey(yesterday)) {
    return `Kemarin, ${d} ${MONTH_NAMES_SHORT[m - 1]}`;
  }
  return `${DAY_NAMES_SHORT[date.getDay()]}, ${d} ${MONTH_NAMES_SHORT[m - 1]} ${y}`;
}

export function getShortDayLabel(dateKey: string): {
  dayName: string;
  dayNum: number;
  isToday: boolean;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    dayName: DAY_NAMES_SHORT[date.getDay()],
    dayNum: d,
    isToday: dateKey === getDateKey(new Date()),
  };
}

export function loadLogsForUser(userId: string): DailyLogsMap {
  try {
    const raw = localStorage.getItem(logsKeyFor(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLogsForUser(userId: string, logs: DailyLogsMap): void {
  try {
    localStorage.setItem(logsKeyFor(userId), JSON.stringify(logs));
  } catch {
    // Ignore
  }
}

export function loadTargetForUser(userId: string): number {
  try {
    const raw = localStorage.getItem(targetKeyFor(userId));
    if (!raw) return DEFAULT_TARGET_CALORIES;
    const val = Number(raw);
    if (Number.isFinite(val) && val >= 1000 && val <= 4500) {
      return Math.round(val / 50) * 50;
    }
    return DEFAULT_TARGET_CALORIES;
  } catch {
    return DEFAULT_TARGET_CALORIES;
  }
}

export function saveTargetForUser(userId: string, target: number): void {
  try {
    localStorage.setItem(targetKeyFor(userId), String(target));
  } catch {
    // Ignore
  }
}

export function calculateTotals(entries: LogEntry[]): MacroTotals {
  return entries.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: acc.protein + item.protein,
      carbs: acc.carbs + item.carbs,
      fat: acc.fat + item.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

export function getMacroTargets(targetCalories: number): {
  carbs: number;
  protein: number;
  fat: number;
} {
  return {
    carbs: Math.round((targetCalories * 0.5) / 4),
    protein: Math.round((targetCalories * 0.25) / 4),
    fat: Math.round((targetCalories * 0.25) / 9),
  };
}

function reminderKeyFor(userId: string): string {
  return `takar_reminder_${userId}_v2`;
}

function reminderSentKeyFor(userId: string): string {
  return `takar_reminder_sent_${userId}_v2`;
}

function weightKeyFor(userId: string): string {
  return `takar_weights_${userId}_v2`;
}

export function loadMealReminderForUser(userId: string): boolean {
  try {
    return localStorage.getItem(reminderKeyFor(userId)) === 'true';
  } catch {
    return false;
  }
}

export function saveMealReminderForUser(userId: string, enabled: boolean): void {
  try {
    localStorage.setItem(reminderKeyFor(userId), enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadReminderSentSlots(userId: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(reminderSentKeyFor(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function markReminderSlotSent(userId: string, slotKey: string): void {
  try {
    const current = loadReminderSentSlots(userId);
    current[slotKey] = true;
    localStorage.setItem(reminderSentKeyFor(userId), JSON.stringify(current));
  } catch {
    // Ignore
  }
}

export function loadWeightEntriesForUser(userId: string): WeightEntry[] {
  try {
    const raw = localStorage.getItem(weightKeyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.dateKey === 'string' &&
          typeof item.weightKg === 'number' &&
          Number.isFinite(item.weightKg)
      )
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  } catch {
    return [];
  }
}

export function saveWeightEntriesForUser(userId: string, entries: WeightEntry[]): void {
  try {
    localStorage.setItem(weightKeyFor(userId), JSON.stringify(entries));
  } catch {
    // Ignore
  }
}

function hydrationKeyFor(userId: string): string {
  return `takar_hydration_${userId}_v2`;
}

export function loadHydrationForUser(userId: string): DailyHydrationMap {
  try {
    const raw = localStorage.getItem(hydrationKeyFor(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHydrationForUser(userId: string, hydration: DailyHydrationMap): void {
  try {
    localStorage.setItem(hydrationKeyFor(userId), JSON.stringify(hydration));
  } catch {
    // Ignore
  }
}
