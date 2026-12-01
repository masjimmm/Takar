export type FoodCategory = 'karbo' | 'lauk' | 'sayur' | 'minuman';

export type MealTime = 'sarapan' | 'siang' | 'malam' | 'camilan';

export type AppTab = 'dashboard' | 'history' | 'catalog' | 'target' | 'admin';

export type PortionMultiplier = 0.5 | 1 | 1.5 | 2;

export interface FoodItem {
  id: string;
  name: string;
  category: FoodCategory;
  portion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  isCustom?: boolean;
}

export interface LogEntry {
  id: string;
  foodId: string;
  name: string;
  category: FoodCategory;
  portion: string;
  multiplier: PortionMultiplier;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealTime: MealTime;
  loggedAt: string;
}

export type DailyLogsMap = Record<string, LogEntry[]>;

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface UserAccount {
  id: string;
  name: string;
  firstName?: string;
  email?: string;
  photoURL?: string;
  uid?: string;
  authMode?: 'google' | 'local' | 'gas';
  pinHash: string;
  lastLoginAt: string;
}

export interface TdeeProfile {
  gender: 'male' | 'female';
  age: number;
  weightKg: number;
  heightCm: number;
  activityLevel: 1.2 | 1.375 | 1.55 | 1.725 | 1.9;
  goal: 'cut' | 'maintain' | 'bulk';
}

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: 'user' | 'admin';
  targetCalories: number;
  mealReminderEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CloudMealRecord extends LogEntry {
  userId: string;
  userName: string;
  userEmail: string;
  dateKey: string;
}

export interface CloudWeightRecord {
  id: string;
  userId: string;
  userName: string;
  dateKey: string;
  weightKg: number;
  updatedAt?: string;
}

export interface SheetSyncRow {
  Timestamp: string;
  Nama_User: string;
  Tanggal: string;
  Sesi_Makan: string;
  Nama_Menu: string;
  Kategori: string;
  Porsi: string;
  Kalori: number;
  Protein: number;
  Karbohidrat: number;
  Lemak: number;
}

export interface NutritionTip {
  id: string;
  title: string;
  body: string;
  highlight: string;
}

export interface WeightEntry {
  dateKey: string;
  weightKg: number;
  updatedAt: string;
}

export type DailyHydrationMap = Record<string, number>;
