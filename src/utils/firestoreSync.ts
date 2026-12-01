import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isAdminUser,
  OperationType,
} from '../firebase';
import type {
  CloudMealRecord,
  CloudUserProfile,
  CloudWeightRecord,
  DailyHydrationMap,
  DailyLogsMap,
  FoodCategory,
  LogEntry,
  MealTime,
  PortionMultiplier,
  WeightEntry,
} from '../types';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const ALLOWED_MEAL_TIMES: MealTime[] = ['sarapan', 'siang', 'malam', 'camilan'];
const ALLOWED_CATEGORIES: FoodCategory[] = ['karbo', 'lauk', 'sayur', 'minuman'];
const ALLOWED_MULTIPLIERS: PortionMultiplier[] = [0.5, 1, 1.5, 2];

function sanitizeId(raw: string, maxLen = 128): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : `id-${Date.now()}`;
}

function sanitizeText(raw: string, maxLen: number, fallback: string): string {
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function clampNumber(value: number, min: number, max: number, decimals = 1): number {
  const safe = Number.isFinite(value) ? value : min;
  const clamped = Math.min(max, Math.max(min, safe));
  return Number(clamped.toFixed(decimals));
}

function sanitizeDateKey(dateKey: string): string {
  if (DATE_KEY_REGEX.test(dateKey)) return dateKey;
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeIsoTimestamp(raw: string): string {
  if (ISO_TIMESTAMP_REGEX.test(raw)) return raw;
  return new Date().toISOString();
}

function timestampToIso(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return undefined;
}

export async function ensureCloudUserProfile(
  user: User,
  defaults: { targetCalories: number; mealReminderEnabled: boolean }
): Promise<CloudUserProfile> {
  if (!user.email || !user.emailVerified) {
    throw new Error('Akun Google harus memiliki email terverifikasi untuk sinkronisasi cloud.');
  }

  const uid = sanitizeId(user.uid, 128);
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);

    // Ensure bootstrapped admin has a trusted record in /admins/{uid}
    if (isAdminUser(user)) {
      const adminRef = doc(db, 'admins', uid);
      try {
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid,
            email: user.email.slice(0, 160),
            createdAt: serverTimestamp(),
          });
        }
      } catch (adminErr) {
        handleFirestoreError(adminErr, OperationType.WRITE, `admins/${uid}`);
      }
    }

    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: String(data.displayName ?? user.displayName ?? 'Pengguna'),
        email: String(data.email ?? user.email),
        role: data.role === 'admin' ? 'admin' : 'user',
        targetCalories: clampNumber(Number(data.targetCalories ?? defaults.targetCalories), 1200, 3500, 0),
        mealReminderEnabled: Boolean(data.mealReminderEnabled),
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    }

    const displayName = sanitizeText(
      user.displayName || user.email.split('@')[0] || 'Pengguna Takar',
      100,
      'Pengguna Takar'
    );
    const targetCalories = clampNumber(defaults.targetCalories, 1200, 3500, 0);
    const role: 'user' | 'admin' = isAdminUser(user) ? 'admin' : 'user';

    await setDoc(userRef, {
      uid,
      displayName,
      email: user.email.slice(0, 160),
      role,
      targetCalories,
      mealReminderEnabled: Boolean(defaults.mealReminderEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid,
      displayName,
      email: user.email.slice(0, 160),
      role,
      targetCalories,
      mealReminderEnabled: Boolean(defaults.mealReminderEnabled),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateCloudUserSettings(
  uid: string,
  patch: {
    displayName?: string;
    targetCalories?: number;
    mealReminderEnabled?: boolean;
  }
): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const path = `users/${safeUid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof patch.displayName === 'string') {
    payload.displayName = sanitizeText(patch.displayName, 100, 'Pengguna Takar');
  }
  if (typeof patch.targetCalories === 'number') {
    payload.targetCalories = clampNumber(patch.targetCalories, 1200, 3500, 0);
  }
  if (typeof patch.mealReminderEnabled === 'boolean') {
    payload.mealReminderEnabled = patch.mealReminderEnabled;
  }

  try {
    await updateDoc(doc(db, 'users', safeUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCloudMealLogs(
  user: User,
  dateKey: string,
  entries: LogEntry[]
): Promise<void> {
  if (!user.email || !user.emailVerified || entries.length === 0) return;

  const safeUid = sanitizeId(user.uid, 128);
  const safeDateKey = sanitizeDateKey(dateKey);
  const safeUserName = sanitizeText(
    user.displayName || user.email.split('@')[0] || 'Pengguna Takar',
    100,
    'Pengguna Takar'
  );
  const safeEmail = user.email.slice(0, 160);

  try {
    const batch = writeBatch(db);
    for (const entry of entries) {
      const safeDocId = sanitizeId(entry.id, 128);
      const safeFoodId = sanitizeId(entry.foodId, 100);
      const safeMealTime: MealTime = ALLOWED_MEAL_TIMES.includes(entry.mealTime)
        ? entry.mealTime
        : 'siang';
      const safeCategory: FoodCategory = ALLOWED_CATEGORIES.includes(entry.category)
        ? entry.category
        : 'lauk';
      const safeMultiplier: PortionMultiplier = ALLOWED_MULTIPLIERS.includes(entry.multiplier)
        ? entry.multiplier
        : 1;

      const ref = doc(db, 'meal_logs', safeDocId);
      batch.set(ref, {
        userId: safeUid,
        userName: safeUserName,
        userEmail: safeEmail,
        dateKey: safeDateKey,
        mealTime: safeMealTime,
        foodId: safeFoodId,
        name: sanitizeText(entry.name, 120, 'Menu'),
        category: safeCategory,
        portion: sanitizeText(entry.portion, 80, '1 porsi'),
        multiplier: safeMultiplier,
        calories: clampNumber(entry.calories, 0, 10000, 1),
        protein: clampNumber(entry.protein, 0, 500, 1),
        carbs: clampNumber(entry.carbs, 0, 1000, 1),
        fat: clampNumber(entry.fat, 0, 500, 1),
        loggedAt: sanitizeIsoTimestamp(entry.loggedAt),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'meal_logs');
  }
}

export async function updateCloudMealLogPortion(
  entryId: string,
  updated: Pick<LogEntry, 'multiplier' | 'calories' | 'protein' | 'carbs' | 'fat'>
): Promise<void> {
  const safeId = sanitizeId(entryId, 128);
  const path = `meal_logs/${safeId}`;
  const safeMultiplier: PortionMultiplier = ALLOWED_MULTIPLIERS.includes(updated.multiplier)
    ? updated.multiplier
    : 1;

  try {
    await updateDoc(doc(db, 'meal_logs', safeId), {
      multiplier: safeMultiplier,
      calories: clampNumber(updated.calories, 0, 10000, 1),
      protein: clampNumber(updated.protein, 0, 500, 1),
      carbs: clampNumber(updated.carbs, 0, 1000, 1),
      fat: clampNumber(updated.fat, 0, 500, 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudMealLogMealTime(
  entryId: string,
  mealTime: MealTime
): Promise<void> {
  const safeId = sanitizeId(entryId, 128);
  const path = `meal_logs/${safeId}`;
  const safeMealTime: MealTime = ALLOWED_MEAL_TIMES.includes(mealTime)
    ? mealTime
    : 'siang';

  try {
    await updateDoc(doc(db, 'meal_logs', safeId), {
      mealTime: safeMealTime,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudMealLog(entryId: string): Promise<void> {
  const safeId = sanitizeId(entryId, 128);
  const path = `meal_logs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'meal_logs', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudMealLogsBatch(entryIds: string[]): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of entryIds) {
      if (!ID_REGEX.test(id)) continue;
      batch.delete(doc(db, 'meal_logs', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'meal_logs');
  }
}

export async function upsertCloudWeightLog(
  user: User,
  dateKey: string,
  weightKg: number
): Promise<void> {
  if (!user.emailVerified) return;
  const safeUid = sanitizeId(user.uid, 128);
  const safeDateKey = sanitizeDateKey(dateKey);
  const docId = sanitizeId(`${safeUid}_${safeDateKey}`, 128);
  const path = `weight_logs/${docId}`;
  const ref = doc(db, 'weight_logs', docId);
  const safeWeight = clampNumber(weightKg, 20, 300, 1);
  const safeName = sanitizeText(
    user.displayName || user.email?.split('@')[0] || 'Pengguna Takar',
    100,
    'Pengguna Takar'
  );

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        weightKg: safeWeight,
        userName: safeName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: safeUid,
        userName: safeName,
        dateKey: safeDateKey,
        weightKg: safeWeight,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudWeightLog(uid: string, dateKey: string): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeDateKey = sanitizeDateKey(dateKey);
  const docId = sanitizeId(`${safeUid}_${safeDateKey}`, 128);
  const path = `weight_logs/${docId}`;
  try {
    await deleteDoc(doc(db, 'weight_logs', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudHydrationLog(
  uid: string,
  dateKey: string,
  glasses: number
): Promise<void> {
  const safeUid = sanitizeId(uid, 128);
  const safeDateKey = sanitizeDateKey(dateKey);
  const docId = sanitizeId(`${safeUid}_${safeDateKey}`, 128);
  const path = `hydration_logs/${docId}`;
  const ref = doc(db, 'hydration_logs', docId);
  const safeGlasses = Math.round(clampNumber(glasses, 0, 24, 0));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        glasses: safeGlasses,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: safeUid,
        dateKey: safeDateKey,
        glasses: safeGlasses,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserMealLogs(
  uid: string,
  onData: (logs: DailyLogsMap) => void
): () => void {
  const q = query(collection(db, 'meal_logs'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const grouped: DailyLogsMap = {};
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const dateKey = String(d.dateKey ?? '');
        if (!DATE_KEY_REGEX.test(dateKey)) return;

        const entry: LogEntry = {
          id: docSnap.id,
          foodId: String(d.foodId ?? ''),
          name: String(d.name ?? ''),
          category: (ALLOWED_CATEGORIES.includes(d.category) ? d.category : 'lauk') as FoodCategory,
          portion: String(d.portion ?? '1 porsi'),
          multiplier: (ALLOWED_MULTIPLIERS.includes(Number(d.multiplier) as PortionMultiplier)
            ? Number(d.multiplier)
            : 1) as PortionMultiplier,
          calories: Number(d.calories ?? 0),
          protein: Number(d.protein ?? 0),
          carbs: Number(d.carbs ?? 0),
          fat: Number(d.fat ?? 0),
          mealTime: (ALLOWED_MEAL_TIMES.includes(d.mealTime) ? d.mealTime : 'siang') as MealTime,
          loggedAt: String(d.loggedAt ?? new Date().toISOString()),
        };

        if (!grouped[dateKey]) {
          grouped[dateKey] = [];
        }
        grouped[dateKey].push(entry);
      });

      // Sort each day's entries chronologically
      for (const key of Object.keys(grouped)) {
        grouped[key].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
      }

      onData(grouped);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'meal_logs');
    }
  );
}

export function subscribeUserWeightLogs(
  uid: string,
  onData: (entries: WeightEntry[]) => void
): () => void {
  const q = query(collection(db, 'weight_logs'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WeightEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const dateKey = String(d.dateKey ?? '');
        if (!DATE_KEY_REGEX.test(dateKey)) return;
        items.push({
          dateKey,
          weightKg: Number(d.weightKg ?? 0),
          updatedAt: timestampToIso(d.updatedAt) ?? new Date().toISOString(),
        });
      });
      items.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'weight_logs');
    }
  );
}

export function subscribeUserHydrationLogs(
  uid: string,
  onData: (map: DailyHydrationMap) => void
): () => void {
  const q = query(collection(db, 'hydration_logs'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: DailyHydrationMap = {};
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const dateKey = String(d.dateKey ?? '');
        if (!DATE_KEY_REGEX.test(dateKey)) return;
        map[dateKey] = Number(d.glasses ?? 0);
      });
      onData(map);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'hydration_logs');
    }
  );
}

// =============================================================================
// Admin Real-Time Unified Listeners (ONLY attach when isAdminUser(user) === true)
// =============================================================================

export function subscribeAllUsersForAdmin(
  onData: (users: CloudUserProfile[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const users: CloudUserProfile[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        users.push({
          uid: docSnap.id,
          displayName: String(d.displayName ?? 'Pengguna'),
          email: String(d.email ?? ''),
          role: d.role === 'admin' ? 'admin' : 'user',
          targetCalories: Number(d.targetCalories ?? 2000),
          mealReminderEnabled: Boolean(d.mealReminderEnabled),
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        });
      });
      users.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
      onData(users);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export function subscribeAllMealLogsForAdmin(
  onData: (records: CloudMealRecord[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'meal_logs'),
    (snapshot) => {
      const records: CloudMealRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        records.push({
          id: docSnap.id,
          userId: String(d.userId ?? ''),
          userName: String(d.userName ?? 'Pengguna'),
          userEmail: String(d.userEmail ?? ''),
          dateKey: String(d.dateKey ?? ''),
          foodId: String(d.foodId ?? ''),
          name: String(d.name ?? ''),
          category: (ALLOWED_CATEGORIES.includes(d.category) ? d.category : 'lauk') as FoodCategory,
          portion: String(d.portion ?? '1 porsi'),
          multiplier: (ALLOWED_MULTIPLIERS.includes(Number(d.multiplier) as PortionMultiplier)
            ? Number(d.multiplier)
            : 1) as PortionMultiplier,
          calories: Number(d.calories ?? 0),
          protein: Number(d.protein ?? 0),
          carbs: Number(d.carbs ?? 0),
          fat: Number(d.fat ?? 0),
          mealTime: (ALLOWED_MEAL_TIMES.includes(d.mealTime) ? d.mealTime : 'siang') as MealTime,
          loggedAt: String(d.loggedAt ?? ''),
        });
      });
      records.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
      onData(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'meal_logs');
    }
  );
}

export function subscribeAllWeightLogsForAdmin(
  onData: (records: CloudWeightRecord[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'weight_logs'),
    (snapshot) => {
      const records: CloudWeightRecord[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        records.push({
          id: docSnap.id,
          userId: String(d.userId ?? ''),
          userName: String(d.userName ?? 'Pengguna'),
          dateKey: String(d.dateKey ?? ''),
          weightKg: Number(d.weightKg ?? 0),
          updatedAt: timestampToIso(d.updatedAt),
        });
      });
      records.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'weight_logs');
    }
  );
}
