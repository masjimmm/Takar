import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Database, LogOut, Plus, Undo2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { AdminExportModal } from './components/AdminExportModal';
import { AdminUnifiedView } from './components/AdminUnifiedView';
import { CalorieRingCard } from './components/CalorieRingCard';
import { EntryDetailSheet } from './components/EntryDetailSheet';
import { FloatingNavBar } from './components/FloatingNavBar';
import { FoodCatalogView } from './components/FoodCatalogView';
import { FoodPickerSheet, type StagedPlateItem } from './components/FoodPickerSheet';
import { HistoryView } from './components/HistoryView';
import { HydrationCard } from './components/HydrationCard';
import { LoginScreen } from './components/LoginScreen';
import { MealJournalList } from './components/MealJournalList';
import { NutritionTipCard } from './components/NutritionTipCard';
import { QuickFavoritesCard } from './components/QuickFavoritesCard';
import { TargetSettingsView } from './components/TargetSettingsView';
import { DEFAULT_FAVORITE_FOOD_IDS, getDefaultMealTime, INDONESIAN_FOODS } from './data/foods';
import { ADMIN_EMAIL, isAdminUser } from './firebase';
import type {
  AppTab,
  CloudMealRecord,
  CloudUserProfile,
  CloudWeightRecord,
  DailyHydrationMap,
  DailyLogsMap,
  FoodItem,
  LogEntry,
  MealTime,
  PortionMultiplier,
  TdeeProfile,
  UserAccount,
  WeightEntry,
} from './types';
import {
  createCloudMealLogs,
  deleteCloudMealLog,
  deleteCloudMealLogsBatch,
  deleteCloudWeightLog,
  ensureCloudUserProfile,
  subscribeAllMealLogsForAdmin,
  subscribeAllUsersForAdmin,
  subscribeAllWeightLogsForAdmin,
  subscribeUserHydrationLogs,
  subscribeUserMealLogs,
  subscribeUserWeightLogs,
  updateCloudMealLogMealTime,
  updateCloudMealLogPortion,
  updateCloudUserSettings,
  upsertCloudHydrationLog,
  upsertCloudWeightLog,
} from './utils/firestoreSync';
import {
  detectAppsScriptSession,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from './utils/googleAuth';
import {
  calculateTotals,
  DEFAULT_TARGET_CALORIES,
  DEFAULT_TDEE_PROFILE,
  extractFirstName,
  formatIndonesianDate,
  getDateKey,
  getLastNDaysKeys,
  getShortDayLabel,
  hashPin,
  loadActiveUser,
  loadCustomFoods,
  loadFavoriteFoodIdsForUser,
  loadHydrationForUser,
  loadLogsForUser,
  loadMealReminderForUser,
  loadReminderSentSlots,
  loadSavedAccounts,
  loadTargetForUser,
  loadTdeeProfileForUser,
  loadWeightEntriesForUser,
  markReminderSlotSent,
  normalizeUserId,
  saveAccountList,
  saveActiveUserSession,
  saveCustomFoods,
  saveFavoriteFoodIdsForUser,
  saveHydrationForUser,
  saveLogsForUser,
  saveMealReminderForUser,
  saveTargetForUser,
  saveTdeeProfileForUser,
  saveWeightEntriesForUser,
} from './utils/storage';
import {
  flushSyncQueueSilently,
  syncEntriesInBackground,
  syncHydrationInBackground,
  syncMealDeleteInBackground,
  syncMealUpdateInBackground,
  syncProfileTargetInBackground,
} from './utils/sync';

interface ToastState {
  message: string;
  isReminder?: boolean;
  reminderMeal?: MealTime;
  undoEntry?: { dateKey: string; entry: LogEntry };
}

const MEAL_REMINDER_SLOTS: {
  hour: number;
  label: string;
  mealTime: MealTime;
  prompt: string;
}[] = [
  {
    hour: 7,
    label: '07:00',
    mealTime: 'sarapan',
    prompt: 'Waktunya sarapan (07:00). Yuk catat menu pagimu agar asupan tetap terpantau!',
  },
  {
    hour: 12,
    label: '12:00',
    mealTime: 'siang',
    prompt: 'Sudah jam makan siang (12:00). Jangan lupa catat piring makan siangmu!',
  },
  {
    hour: 19,
    label: '19:00',
    mealTime: 'malam',
    prompt: 'Waktunya makan malam (19:00). Catat menu malammu untuk melengkapi jurnal hari ini!',
  },
];

function createEntryFromFood(
  food: FoodItem,
  multiplier: PortionMultiplier,
  mealTime: MealTime
): LogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    foodId: food.id,
    name: food.name,
    category: food.category,
    portion: food.portion,
    multiplier,
    calories: Number((food.calories * multiplier).toFixed(1)),
    protein: Number((food.protein * multiplier).toFixed(1)),
    carbs: Number((food.carbs * multiplier).toFixed(1)),
    fat: Number((food.fat * multiplier).toFixed(1)),
    mealTime,
    loggedAt: new Date().toISOString(),
  };
}

export default function App() {
  const [savedAccounts, setSavedAccounts] = useState<UserAccount[]>(() =>
    loadSavedAccounts()
  );
  const [activeUser, setActiveUser] = useState<UserAccount | null>(() =>
    loadActiveUser()
  );
  const [customFoods, setCustomFoods] = useState<FoodItem[]>(() =>
    loadCustomFoods()
  );

  const [logs, setLogs] = useState<DailyLogsMap>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadLogsForUser(initialUser.id) : {};
  });
  const [targetCalories, setTargetCalories] = useState<number>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadTargetForUser(initialUser.id) : DEFAULT_TARGET_CALORIES;
  });
  const [mealReminderEnabled, setMealReminderEnabled] = useState<boolean>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadMealReminderForUser(initialUser.id) : false;
  });
  const [weightEntries, setWeightEntries] = useState<WeightEntry[]>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadWeightEntriesForUser(initialUser.id) : [];
  });
  const [hydrationMap, setHydrationMap] = useState<DailyHydrationMap>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadHydrationForUser(initialUser.id) : {};
  });
  const [favoriteFoodIds, setFavoriteFoodIds] = useState<string[]>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadFavoriteFoodIdsForUser(initialUser.id) : DEFAULT_FAVORITE_FOOD_IDS;
  });
  const [tdeeProfile, setTdeeProfile] = useState<TdeeProfile>(() => {
    const initialUser = loadActiveUser();
    return initialUser ? loadTdeeProfileForUser(initialUser.id) : DEFAULT_TDEE_PROFILE;
  });

  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    getDateKey(new Date())
  );
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerMealTime, setPickerMealTime] = useState<MealTime>(() =>
    getDefaultMealTime()
  );
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const targetSyncTimerRef = useRef<number | null>(null);
  const logsRef = useRef<DailyLogsMap>(logs);
  const targetRef = useRef<number>(targetCalories);
  const reminderRef = useRef<boolean>(mealReminderEnabled);
  const activeUserRef = useRef<UserAccount | null>(activeUser);

  // Firebase Auth, Google Identity Services & GAS Auto-Detect State
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isDetectingGas, setIsDetectingGas] = useState(false);
  const [cloudProfileReady, setCloudProfileReady] = useState(false);

  // Admin Real-Time Unified Data State (ONLY populated for Super Admin jimmyjuan0305@gmail.com)
  const [adminUsers, setAdminUsers] = useState<CloudUserProfile[]>([]);
  const [adminMeals, setAdminMeals] = useState<CloudMealRecord[]>([]);
  const [adminWeights, setAdminWeights] = useState<CloudWeightRecord[]>([]);

  const isSuperAdmin =
    isAdminUser(googleUser) ||
    (activeUser?.authMode === 'gas' &&
      activeUser.email?.toLowerCase() === ADMIN_EMAIL);
  const isCloudUser = Boolean(googleUser && googleUser.emailVerified && cloudProfileReady);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  useEffect(() => {
    targetRef.current = targetCalories;
  }, [targetCalories]);

  useEffect(() => {
    reminderRef.current = mealReminderEnabled;
  }, [mealReminderEnabled]);

  useEffect(() => {
    activeUserRef.current = activeUser;
  }, [activeUser]);

  const showToast = useCallback((nextToast: ToastState, durationMs = 3400) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(nextToast);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, durationMs);
  }, []);

  // Auto-detect active Google session when running inside Google Apps Script Web App
  useEffect(() => {
    let cancelled = false;
    setIsDetectingGas(true);
    void detectAppsScriptSession().then((gasUser) => {
      if (cancelled) return;
      setIsDetectingGas(false);
      if (!gasUser || !gasUser.email) return;

      const userId = normalizeUserId(gasUser.email);
      const account: UserAccount = {
        id: userId,
        name: gasUser.name || extractFirstName(undefined, gasUser.email),
        firstName: gasUser.firstName || extractFirstName(gasUser.name, gasUser.email),
        email: gasUser.email,
        photoURL: gasUser.photoURL || undefined,
        authMode: 'gas',
        pinHash: hashPin(gasUser.email),
        lastLoginAt: new Date().toISOString(),
      };
      setActiveUser(account);
      saveActiveUserSession(account);
      setLogs(loadLogsForUser(account.id));
      const loadedTarget = loadTargetForUser(account.id);
      const loadedReminder = loadMealReminderForUser(account.id);
      setTargetCalories(loadedTarget);
      setMealReminderEnabled(loadedReminder);
      setWeightEntries(loadWeightEntriesForUser(account.id));
      setHydrationMap(loadHydrationForUser(account.id));
      setFavoriteFoodIds(loadFavoriteFoodIdsForUser(account.id));
      setTdeeProfile(loadTdeeProfileForUser(account.id));
      syncProfileTargetInBackground(account, loadedTarget, loadedReminder);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(true);
      },
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(false);
      }
    );
    return unsubscribe;
  }, []);

  // Ensure cloud user profile exists and attach real-time Firestore listeners
  useEffect(() => {
    if (!googleUser || !googleUser.emailVerified) {
      setCloudProfileReady(false);
      setAdminUsers([]);
      setAdminMeals([]);
      setAdminWeights([]);
      return;
    }

    let cancelled = false;
    const unsubscribers: (() => void)[] = [];

    (async () => {
      try {
        const profile = await ensureCloudUserProfile(googleUser, {
          targetCalories: targetRef.current,
          mealReminderEnabled: reminderRef.current,
        });
        if (cancelled) return;

        setCloudProfileReady(true);
        setTargetCalories(profile.targetCalories);
        setMealReminderEnabled(profile.mealReminderEnabled);

        const firstName = extractFirstName(
          googleUser.displayName || profile.displayName,
          profile.email
        );
        const googleAccount: UserAccount = {
          id: normalizeUserId(profile.email || profile.uid),
          uid: profile.uid,
          email: profile.email,
          name: profile.displayName,
          firstName,
          photoURL: googleUser.photoURL || undefined,
          authMode: 'google',
          pinHash: hashPin(profile.uid.slice(0, 6)),
          lastLoginAt: new Date().toISOString(),
        };
        setActiveUser(googleAccount);
        saveActiveUserSession(googleAccount);
        setFavoriteFoodIds(loadFavoriteFoodIdsForUser(googleAccount.id));
        setTdeeProfile(loadTdeeProfileForUser(googleAccount.id));

        // Attach real-time user listeners
        unsubscribers.push(
          subscribeUserMealLogs(googleUser.uid, (cloudLogs) => {
            if (!cancelled) setLogs(cloudLogs);
          })
        );
        unsubscribers.push(
          subscribeUserWeightLogs(googleUser.uid, (cloudWeights) => {
            if (!cancelled) setWeightEntries(cloudWeights);
          })
        );
        unsubscribers.push(
          subscribeUserHydrationLogs(googleUser.uid, (cloudHydration) => {
            if (!cancelled) setHydrationMap(cloudHydration);
          })
        );

        // Attach Admin real-time unified listeners ONLY for verified Super Admin
        if (isAdminUser(googleUser)) {
          unsubscribers.push(
            subscribeAllUsersForAdmin((users) => {
              if (!cancelled) setAdminUsers(users);
            })
          );
          unsubscribers.push(
            subscribeAllMealLogsForAdmin((records) => {
              if (!cancelled) setAdminMeals(records);
            })
          );
          unsubscribers.push(
            subscribeAllWeightLogsForAdmin((records) => {
              if (!cancelled) setAdminWeights(records);
            })
          );
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Gagal menginisialisasi sinkronisasi cloud:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, [googleUser]);

  // Silent background retry of queued Apps Script auto-sync events
  useEffect(() => {
    void flushSyncQueueSilently();
    const handleOnline = () => {
      void flushSyncQueueSilently();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, []);

  // Local cache mirror per active user (supports fast reload & offline mode)
  useEffect(() => {
    if (!activeUser) return;
    saveLogsForUser(activeUser.id, logs);
  }, [activeUser, logs]);

  useEffect(() => {
    if (!activeUser) return;
    saveTargetForUser(activeUser.id, targetCalories);
  }, [activeUser, targetCalories]);

  useEffect(() => {
    if (!activeUser) return;
    saveMealReminderForUser(activeUser.id, mealReminderEnabled);
  }, [activeUser, mealReminderEnabled]);

  useEffect(() => {
    if (!activeUser) return;
    saveWeightEntriesForUser(activeUser.id, weightEntries);
  }, [activeUser, weightEntries]);

  useEffect(() => {
    if (!activeUser) return;
    saveHydrationForUser(activeUser.id, hydrationMap);
  }, [activeUser, hydrationMap]);

  useEffect(() => {
    if (!activeUser) return;
    saveFavoriteFoodIdsForUser(activeUser.id, favoriteFoodIds);
  }, [activeUser, favoriteFoodIds]);

  useEffect(() => {
    if (!activeUser) return;
    saveTdeeProfileForUser(activeUser.id, tdeeProfile);
  }, [activeUser, tdeeProfile]);

  useEffect(() => {
    saveCustomFoods(customFoods);
  }, [customFoods]);

  // Guard: if a non-admin ever ends up on 'admin' tab, redirect immediately to dashboard
  useEffect(() => {
    if (!isSuperAdmin && activeTab === 'admin') {
      setActiveTab('dashboard');
      setIsAdminModalOpen(false);
    }
  }, [isSuperAdmin, activeTab]);

  // Smart meal reminder scheduler for standard meal hours (07:00, 12:00, 19:00)
  useEffect(() => {
    if (!activeUser || !mealReminderEnabled) return;

    const checkMealReminder = () => {
      const now = new Date();
      const hour = now.getHours();
      const todayKey = getDateKey(now);

      const matchedSlot = MEAL_REMINDER_SLOTS.find((slot) => slot.hour === hour);
      if (!matchedSlot) return;

      const slotStorageKey = `${todayKey}_${matchedSlot.hour}`;
      const sentMap = loadReminderSentSlots(activeUser.id);
      if (sentMap[slotStorageKey]) return;

      const todayLogs = logsRef.current[todayKey] ?? [];
      const alreadyLoggedMeal = todayLogs.some(
        (entry) => entry.mealTime === matchedSlot.mealTime
      );
      if (alreadyLoggedMeal) {
        markReminderSlotSent(activeUser.id, slotStorageKey);
        return;
      }

      markReminderSlotSent(activeUser.id, slotStorageKey);
      showToast(
        {
          message: matchedSlot.prompt,
          isReminder: true,
          reminderMeal: matchedSlot.mealTime,
        },
        7000
      );
    };

    checkMealReminder();
    const timerId = window.setInterval(checkMealReminder, 30000);
    return () => window.clearInterval(timerId);
  }, [activeUser, mealReminderEnabled, showToast]);

  const handleLoginSuccess = (account: UserAccount) => {
    const nextAccounts = [
      account,
      ...savedAccounts.filter((a) => a.id !== account.id),
    ].slice(0, 6);

    setSavedAccounts(nextAccounts);
    saveAccountList(nextAccounts);
    saveActiveUserSession(account);

    setActiveUser(account);
    setLogs(loadLogsForUser(account.id));
    setTargetCalories(loadTargetForUser(account.id));
    setMealReminderEnabled(loadMealReminderForUser(account.id));
    setWeightEntries(loadWeightEntriesForUser(account.id));
    setHydrationMap(loadHydrationForUser(account.id));
    setFavoriteFoodIds(loadFavoriteFoodIdsForUser(account.id));
    setTdeeProfile(loadTdeeProfileForUser(account.id));
    setSelectedDateKey(getDateKey(new Date()));
    setActiveTab('dashboard');
    setSelectedEntryId(null);
    setIsPickerOpen(false);
    void flushSyncQueueSilently();
  };

  const handleRemoveSavedAccount = (accountId: string) => {
    const next = savedAccounts.filter((a) => a.id !== accountId);
    setSavedAccounts(next);
    saveAccountList(next);
  };

  const handleLogout = async () => {
    if (googleUser) {
      await googleSignOut();
      setGoogleUser(null);
      setHasGoogleToken(false);
      setCloudProfileReady(false);
      setAdminUsers([]);
      setAdminMeals([]);
      setAdminWeights([]);
    }
    saveActiveUserSession(null);
    setActiveUser(null);
    setIsAdminModalOpen(false);
    setActiveTab('dashboard');
    setSelectedEntryId(null);
    setIsPickerOpen(false);
    setToast(null);
  };

  const finalizeGoogleUserSession = useCallback(
    async (user: User, accessToken: string | null) => {
      const wasLocalMode = activeUserRef.current?.authMode === 'local';
      const localLogsSnapshot = wasLocalMode ? { ...logsRef.current } : {};

      setGoogleUser(user);
      setHasGoogleToken(Boolean(accessToken));

      const profile = await ensureCloudUserProfile(user, {
        targetCalories: targetRef.current,
        mealReminderEnabled: reminderRef.current,
      });
      setCloudProfileReady(true);

      const firstName = extractFirstName(
        user.displayName || profile.displayName,
        profile.email
      );
      const account: UserAccount = {
        id: normalizeUserId(profile.email || profile.uid),
        uid: profile.uid,
        email: profile.email,
        name: profile.displayName,
        firstName,
        photoURL: user.photoURL || undefined,
        authMode: 'google',
        pinHash: hashPin(profile.uid.slice(0, 6)),
        lastLoginAt: new Date().toISOString(),
      };

      setSavedAccounts((prev) => {
        const nextAccounts = [
          account,
          ...prev.filter((a) => a.id !== account.id),
        ].slice(0, 6);
        saveAccountList(nextAccounts);
        return nextAccounts;
      });
      saveActiveUserSession(account);
      setActiveUser(account);
      setFavoriteFoodIds(loadFavoriteFoodIdsForUser(account.id));
      setTdeeProfile(loadTdeeProfileForUser(account.id));
      syncProfileTargetInBackground(
        account,
        profile.targetCalories,
        profile.mealReminderEnabled
      );

      // If upgrading from local mode, upload existing local meal logs to Firestore & GAS
      if (wasLocalMode) {
        const entriesByDate = Object.entries(localLogsSnapshot);
        let migratedCount = 0;
        for (const [dateKey, dayEntries] of entriesByDate) {
          if (dayEntries.length > 0) {
            await createCloudMealLogs(user, dateKey, dayEntries);
            syncEntriesInBackground(account, dateKey, dayEntries);
            migratedCount += dayEntries.length;
          }
        }
        if (migratedCount > 0) {
          showToast({
            message: `${migratedCount} catatan lokal berhasil disinkronkan`,
          });
          return;
        }
      }

      showToast({
        message: isAdminUser(user)
          ? `Halo, ${firstName}! Masuk sebagai Super Admin`
          : `Halo, ${firstName}! Sesi Google tersimpan otomatis`,
      });
    },
    [showToast]
  );

  const handleGoogleLogin = async (requestWorkspaceScopes = false) => {
    setIsGoogleSigningIn(true);
    try {
      const { user, accessToken } = await googleSignIn(requestWorkspaceScopes);
      await finalizeGoogleUserSession(user, accessToken);
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  const handleGoogleOneTapSuccess = useCallback(
    async (user: User) => {
      setIsGoogleSigningIn(true);
      try {
        await finalizeGoogleUserSession(user, null);
      } catch (err) {
        console.error('Gagal menyelesaikan login Google One Tap:', err);
      } finally {
        setIsGoogleSigningIn(false);
      }
    },
    [finalizeGoogleUserSession]
  );

  const handleAdminSheetsConnect = async () => {
    try {
      await handleGoogleLogin(true);
    } catch (err) {
      showToast({
        message:
          err instanceof Error ? err.message : 'Gagal menghubungkan Google Sheets.',
      });
    }
  };

  const handleGoogleDisconnectSheets = async () => {
    setHasGoogleToken(false);
    showToast({ message: 'Sesi token Google Sheets dibersihkan' });
  };

  const handleGoogleTokenExpired = () => {
    setHasGoogleToken(false);
  };

  const handleAddCustomFood = (food: FoodItem) => {
    setCustomFoods((prev) => [food, ...prev]);
  };

  const handleToggleFavorite = (foodId: string) => {
    setFavoriteFoodIds((prev) => {
      if (prev.includes(foodId)) {
        return prev.filter((id) => id !== foodId);
      }
      return [foodId, ...prev];
    });
  };

  const allKnownFoods = useMemo(
    () => [...customFoods, ...INDONESIAN_FOODS],
    [customFoods]
  );

  const last7Keys = useMemo(() => getLastNDaysKeys(7), []);
  const selectedEntries = useMemo(
    () => logs[selectedDateKey] ?? [],
    [logs, selectedDateKey]
  );
  const selectedTotals = useMemo(
    () => calculateTotals(selectedEntries),
    [selectedEntries]
  );
  const selectedDateLabel = useMemo(
    () => formatIndonesianDate(selectedDateKey),
    [selectedDateKey]
  );

  const selectedEntry = useMemo(
    () => selectedEntries.find((e) => e.id === selectedEntryId) ?? null,
    [selectedEntries, selectedEntryId]
  );

  if (!activeUser) {
    return (
      <LoginScreen
        savedAccounts={savedAccounts}
        isGoogleSigningIn={isGoogleSigningIn}
        isDetectingGas={isDetectingGas}
        onLoginSuccess={handleLoginSuccess}
        onGoogleLogin={() => handleGoogleLogin(false)}
        onGoogleOneTapSuccess={handleGoogleOneTapSuccess}
        onRemoveSavedAccount={handleRemoveSavedAccount}
      />
    );
  }

  const displayFirstName =
    activeUser.firstName || extractFirstName(activeUser.name, activeUser.email);
  const avatarInitials = activeUser.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleOpenPicker = (meal?: MealTime) => {
    setPickerMealTime(meal ?? getDefaultMealTime());
    setIsPickerOpen(true);
  };

  const handleChangeTargetCalories = (nextTarget: number) => {
    setTargetCalories(nextTarget);
    if (targetSyncTimerRef.current) {
      window.clearTimeout(targetSyncTimerRef.current);
    }
    targetSyncTimerRef.current = window.setTimeout(() => {
      if (isCloudUser && googleUser) {
        void updateCloudUserSettings(googleUser.uid, { targetCalories: nextTarget }).catch(
          (err) => console.error('Gagal menyinkronkan target kalori:', err)
        );
      }
      syncProfileTargetInBackground(activeUser, nextTarget, reminderRef.current);
    }, 380);
  };

  const handleApplyTdeeTarget = (recommendedCalories: number) => {
    handleChangeTargetCalories(recommendedCalories);
    showToast({
      message: `Target harian diterapkan: ${recommendedCalories.toLocaleString('id-ID')} kkal`,
    });
  };

  const handleToggleMealReminder = (enabled: boolean) => {
    setMealReminderEnabled(enabled);
    if (isCloudUser && googleUser) {
      void updateCloudUserSettings(googleUser.uid, { mealReminderEnabled: enabled }).catch(
        (err) => console.error('Gagal menyinkronkan pengingat makan:', err)
      );
    }
    syncProfileTargetInBackground(activeUser, targetRef.current, enabled);
    if (enabled) {
      showToast({
        message: 'Pengingat makan aktif untuk pukul 07:00, 12:00, dan 19:00',
        isReminder: true,
      });
    } else {
      showToast({ message: 'Pengingat makan dinonaktifkan' });
    }
  };

  const handlePreviewMealReminder = () => {
    const hour = new Date().getHours();
    const slot =
      hour < 11
        ? MEAL_REMINDER_SLOTS[0]
        : hour < 16
          ? MEAL_REMINDER_SLOTS[1]
          : MEAL_REMINDER_SLOTS[2];

    showToast(
      {
        message: slot.prompt,
        isReminder: true,
        reminderMeal: slot.mealTime,
      },
      6500
    );
  };

  const handleSaveWeight = (dateKey: string, weightKg: number) => {
    setWeightEntries((prev) => {
      const filtered = prev.filter((item) => item.dateKey !== dateKey);
      return [
        ...filtered,
        { dateKey, weightKg, updatedAt: new Date().toISOString() },
      ].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    });
    if (isCloudUser && googleUser) {
      void upsertCloudWeightLog(googleUser, dateKey, weightKg).catch((err) =>
        console.error('Gagal menyinkronkan berat badan:', err)
      );
    }
    showToast({
      message: `Berat badan ${weightKg.toFixed(1)} kg tersimpan`,
    });
  };

  const handleDeleteWeight = (dateKey: string) => {
    setWeightEntries((prev) => prev.filter((item) => item.dateKey !== dateKey));
    if (isCloudUser && googleUser) {
      void deleteCloudWeightLog(googleUser.uid, dateKey).catch((err) =>
        console.error('Gagal menghapus berat badan cloud:', err)
      );
    }
    showToast({ message: 'Catatan berat badan dihapus' });
  };

  const handleChangeHydration = (nextGlasses: number) => {
    setHydrationMap((prev) => ({
      ...prev,
      [selectedDateKey]: nextGlasses,
    }));
    if (isCloudUser && googleUser) {
      void upsertCloudHydrationLog(googleUser.uid, selectedDateKey, nextGlasses).catch((err) =>
        console.error('Gagal menyinkronkan hidrasi:', err)
      );
    }
    syncHydrationInBackground(activeUser, selectedDateKey, nextGlasses);
  };

  const handleSavePlate = (items: StagedPlateItem[], mealTime: MealTime) => {
    const newEntries = items.map(({ food, multiplier }) =>
      createEntryFromFood(food, multiplier, mealTime)
    );
    const addedKcal = Math.round(
      newEntries.reduce((sum, item) => sum + item.calories, 0)
    );

    setLogs((prev) => ({
      ...prev,
      [selectedDateKey]: [...(prev[selectedDateKey] ?? []), ...newEntries],
    }));

    const waterGlassesAdded = items
      .filter(({ food }) => food.id === 'air-putih')
      .reduce((sum, { multiplier }) => sum + Math.max(1, Math.round(multiplier)), 0);
    if (waterGlassesAdded > 0) {
      const nextGlasses = Math.min(
        16,
        (hydrationMap[selectedDateKey] ?? 0) + waterGlassesAdded
      );
      handleChangeHydration(nextGlasses);
    }

    if (isCloudUser && googleUser) {
      void createCloudMealLogs(googleUser, selectedDateKey, newEntries).catch((err) =>
        console.error('Gagal menyinkronkan catatan piring ke cloud:', err)
      );
    }
    syncEntriesInBackground(activeUser, selectedDateKey, newEntries);

    showToast({
      message: `${newEntries.length} item tersimpan (+${addedKcal.toLocaleString('id-ID')} kkal)`,
    });
  };

  const handleQuickAddFood = (food: FoodItem, mealTime: MealTime) => {
    const entry = createEntryFromFood(food, 1, mealTime);
    setLogs((prev) => ({
      ...prev,
      [selectedDateKey]: [...(prev[selectedDateKey] ?? []), entry],
    }));

    if (food.id === 'air-putih') {
      const nextGlasses = Math.min(16, (hydrationMap[selectedDateKey] ?? 0) + 1);
      handleChangeHydration(nextGlasses);
    }

    if (isCloudUser && googleUser) {
      void createCloudMealLogs(googleUser, selectedDateKey, [entry]).catch((err) =>
        console.error('Gagal menyinkronkan menu cepat ke cloud:', err)
      );
    }
    syncEntriesInBackground(activeUser, selectedDateKey, [entry]);

    showToast({
      message: `${food.name} tersimpan (+${food.calories} kkal)`,
    });
  };

  const handleDeleteEntry = (entryId: string) => {
    const existing = selectedEntries.find((item) => item.id === entryId);
    if (!existing) return;

    setLogs((prev) => ({
      ...prev,
      [selectedDateKey]: (prev[selectedDateKey] ?? []).filter(
        (item) => item.id !== entryId
      ),
    }));

    if (isCloudUser) {
      void deleteCloudMealLog(entryId).catch((err) =>
        console.error('Gagal menghapus catatan di cloud:', err)
      );
    }
    syncMealDeleteInBackground(activeUser, [entryId]);

    if (selectedEntryId === entryId) {
      setSelectedEntryId(null);
    }

    showToast({
      message: `${existing.name} dihapus`,
      undoEntry: { dateKey: selectedDateKey, entry: existing },
    });
  };

  const handleUndoDelete = () => {
    if (!toast?.undoEntry) return;
    const { dateKey, entry } = toast.undoEntry;
    setLogs((prev) => ({
      ...prev,
      [dateKey]: [...(prev[dateKey] ?? []), entry],
    }));
    if (isCloudUser && googleUser) {
      void createCloudMealLogs(googleUser, dateKey, [entry]).catch((err) =>
        console.error('Gagal memulihkan catatan ke cloud:', err)
      );
    }
    syncEntriesInBackground(activeUser, dateKey, [entry]);
    setToast(null);
  };

  const handleUpdateMultiplier = (entryId: string, multiplier: PortionMultiplier) => {
    let updatedPayload: Pick<
      LogEntry,
      'multiplier' | 'calories' | 'protein' | 'carbs' | 'fat'
    > | null = null;
    let updatedFullEntry: LogEntry | null = null;

    setLogs((prev) => {
      const dayEntries = prev[selectedDateKey] ?? [];
      return {
        ...prev,
        [selectedDateKey]: dayEntries.map((entry) => {
          if (entry.id !== entryId) return entry;
          const baseFood = allKnownFoods.find((f) => f.id === entry.foodId);
          const baseCal = baseFood ? baseFood.calories : entry.calories / entry.multiplier;
          const basePro = baseFood ? baseFood.protein : entry.protein / entry.multiplier;
          const baseCarbs = baseFood ? baseFood.carbs : entry.carbs / entry.multiplier;
          const baseFat = baseFood ? baseFood.fat : entry.fat / entry.multiplier;
          updatedPayload = {
            multiplier,
            calories: Number((baseCal * multiplier).toFixed(1)),
            protein: Number((basePro * multiplier).toFixed(1)),
            carbs: Number((baseCarbs * multiplier).toFixed(1)),
            fat: Number((baseFat * multiplier).toFixed(1)),
          };
          updatedFullEntry = {
            ...entry,
            ...updatedPayload,
          };
          return updatedFullEntry;
        }),
      };
    });

    if (isCloudUser && updatedPayload) {
      void updateCloudMealLogPortion(entryId, updatedPayload).catch((err) =>
        console.error('Gagal memperbarui porsi di cloud:', err)
      );
    }
    if (updatedFullEntry) {
      syncMealUpdateInBackground(activeUser, selectedDateKey, updatedFullEntry);
    }
  };

  const handleUpdateMealTime = (entryId: string, mealTime: MealTime) => {
    let updatedFullEntry: LogEntry | null = null;
    setLogs((prev) => ({
      ...prev,
      [selectedDateKey]: (prev[selectedDateKey] ?? []).map((entry) => {
        if (entry.id !== entryId) return entry;
        updatedFullEntry = { ...entry, mealTime };
        return updatedFullEntry;
      }),
    }));
    if (isCloudUser) {
      void updateCloudMealLogMealTime(entryId, mealTime).catch((err) =>
        console.error('Gagal memperbarui sesi makan di cloud:', err)
      );
    }
    if (updatedFullEntry) {
      syncMealUpdateInBackground(activeUser, selectedDateKey, updatedFullEntry);
    }
  };

  const handleResetSelectedDay = () => {
    const idsToDelete = (logs[selectedDateKey] ?? []).map((item) => item.id);
    setLogs((prev) => {
      const next = { ...prev };
      delete next[selectedDateKey];
      return next;
    });
    if (isCloudUser && idsToDelete.length > 0) {
      void deleteCloudMealLogsBatch(idsToDelete).catch((err) =>
        console.error('Gagal mengosongkan catatan hari ini di cloud:', err)
      );
    }
    if (idsToDelete.length > 0) {
      syncMealDeleteInBackground(activeUser, idsToDelete);
    }
    showToast({ message: `Catatan ${selectedDateLabel} dikosongkan` });
  };

  const handleJumpToDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setActiveTab('dashboard');
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {/* Bright Pastel Animated Mesh Gradient Background */}
      <div className="mesh-canvas" aria-hidden="true">
        <div className="mesh-orb mesh-orb-1" />
        <div className="mesh-orb mesh-orb-2" />
        <div className="mesh-orb mesh-orb-3" />
        <div className="mesh-orb mesh-orb-4" />
      </div>

      {/* Main Scrollable Viewport */}
      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4 pb-28">
        {/* Compact Non-Sticky Header with User Avatar & Exclusive Super Admin Trigger */}
        <header className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            {activeUser.photoURL ? (
              <img
                src={activeUser.photoURL}
                alt={activeUser.name}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white text-xs font-bold flex items-center justify-center border-2 border-white shadow-sm shrink-0">
                {avatarInitials}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 leading-tight whitespace-nowrap">
                Takar
              </h1>
              <p className="text-xs font-medium text-slate-600 truncate">
                Halo, <span className="font-semibold text-slate-900">{displayFirstName}</span>
                {activeUser.email && (
                  <span className="hidden sm:inline text-slate-500"> · {activeUser.email}</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Exclusive Super Admin Button (Completely hidden from all regular users) */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(true)}
                className="min-h-[44px] px-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-slate-900/15 whitespace-nowrap active:scale-95 transition-all ios-transition"
              >
                <Database className="w-4 h-4 text-sky-300 shrink-0" />
                <span>Admin &amp; Database</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="min-h-[44px] px-3.5 rounded-2xl ios-glass text-xs font-semibold text-slate-700 hover:text-slate-950 flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-all ios-transition"
            >
              <LogOut className="w-4 h-4 text-slate-500" />
              Keluar
            </button>
          </div>
        </header>

        {/* Horizontal 7-Day Date Strip */}
        {(activeTab === 'dashboard' || activeTab === 'catalog') && (
          <div
            aria-label="Pilih Tanggal"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-4 pb-0.5"
          >
            {last7Keys.map((key) => {
              const { dayName, dayNum, isToday } = getShortDayLabel(key);
              const isSelected = key === selectedDateKey;
              const dayCalories = calculateTotals(logs[key] ?? []).calories;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDateKey(key)}
                  className={`min-w-[54px] min-h-[56px] flex-1 sm:flex-initial sm:min-w-[68px] px-2 py-2 rounded-2xl flex flex-col items-center justify-center border transition-all ios-transition active:scale-95 ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-md shadow-slate-900/15'
                      : 'ios-glass text-slate-700 hover:bg-white/75'
                  }`}
                >
                  <span className="text-[10px] font-medium opacity-75">
                    {isToday ? 'Hari Ini' : dayName}
                  </span>
                  <span className="font-mono-num text-sm font-semibold leading-tight mt-0.5">
                    {dayNum}
                  </span>
                  <span
                    className={`font-mono-num text-[9px] mt-0.5 ${
                      isSelected ? 'text-emerald-300' : 'text-emerald-700'
                    }`}
                  >
                    {dayCalories > 0 ? Math.round(dayCalories) : '·'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active View Content */}
        <main>
          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              <NutritionTipCard />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
                  <CalorieRingCard
                    totals={selectedTotals}
                    targetCalories={targetCalories}
                    selectedDateLabel={selectedDateLabel}
                  />
                  <HydrationCard
                    glasses={hydrationMap[selectedDateKey] ?? 0}
                    onChangeGlasses={handleChangeHydration}
                  />
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <QuickFavoritesCard
                    favoriteFoodIds={favoriteFoodIds}
                    allFoods={allKnownFoods}
                    defaultMealTime={getDefaultMealTime()}
                    onQuickAddFood={handleQuickAddFood}
                    onManageFavorites={() => setActiveTab('catalog')}
                  />
                  <MealJournalList
                    entries={selectedEntries}
                    onOpenAddForMeal={(meal) => handleOpenPicker(meal)}
                    onDeleteEntry={handleDeleteEntry}
                    onSelectEntry={(entry) => setSelectedEntryId(entry.id)}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <HistoryView
              logs={logs}
              targetCalories={targetCalories}
              userName={activeUser.name}
              onJumpToDate={handleJumpToDate}
            />
          )}

          {activeTab === 'catalog' && (
            <FoodCatalogView
              defaultMealTime={getDefaultMealTime()}
              customFoods={customFoods}
              favoriteFoodIds={favoriteFoodIds}
              onToggleFavorite={handleToggleFavorite}
              onQuickAddFood={handleQuickAddFood}
            />
          )}

          {activeTab === 'target' && (
            <TargetSettingsView
              targetCalories={targetCalories}
              userName={activeUser.name}
              onChangeTarget={handleChangeTargetCalories}
              onResetSelectedDay={handleResetSelectedDay}
              selectedDateLabel={selectedDateLabel}
              selectedDayItemCount={selectedEntries.length}
              mealReminderEnabled={mealReminderEnabled}
              onToggleMealReminder={handleToggleMealReminder}
              onPreviewMealReminder={handlePreviewMealReminder}
              weightEntries={weightEntries}
              onSaveWeight={handleSaveWeight}
              onDeleteWeight={handleDeleteWeight}
              tdeeProfile={tdeeProfile}
              onChangeTdeeProfile={setTdeeProfile}
              onApplyTdeeTarget={handleApplyTdeeTarget}
              googleUser={googleUser}
              isGoogleSigningIn={isGoogleSigningIn}
              onConnectGoogleAccount={async () => {
                try {
                  await handleGoogleLogin(false);
                } catch (err) {
                  showToast({
                    message:
                      err instanceof Error
                        ? err.message
                        : 'Gagal menghubungkan akun Google.',
                  });
                }
              }}
            />
          )}

          {activeTab === 'admin' && isSuperAdmin && (
            <AdminUnifiedView
              googleUser={googleUser}
              hasGoogleToken={hasGoogleToken}
              isGoogleSigningIn={isGoogleSigningIn}
              onGoogleSignIn={handleAdminSheetsConnect}
              onGoogleSignOut={handleGoogleDisconnectSheets}
              onGoogleTokenExpired={handleGoogleTokenExpired}
              users={adminUsers}
              allMeals={adminMeals}
              allWeights={adminWeights}
              onOpenAdminModal={() => setIsAdminModalOpen(true)}
              onNotify={(message) => showToast({ message })}
            />
          )}
        </main>
      </div>

      {/* Floating Light Glass Toast Feedback & Smart Meal Reminder */}
      <div
        role="status"
        aria-live="polite"
        style={{
          transform: toast ? 'translate3d(0, 0, 0)' : 'translate3d(0, 20px, 0)',
          transition: 'transform 300ms cubic-bezier(0.32, 0.72, 0, 1), opacity 250ms ease',
        }}
        className={`fixed left-4 right-4 bottom-24 z-40 flex justify-center pointer-events-none ${
          toast ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {toast && (
          <div className="pointer-events-auto max-w-md w-full ios-glass-nav rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {toast.isReminder && (
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
              )}
              <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
                {toast.message}
              </span>
            </div>

            {toast.reminderMeal && (
              <button
                type="button"
                onClick={() => {
                  const meal = toast.reminderMeal;
                  setSelectedDateKey(getDateKey(new Date()));
                  setToast(null);
                  handleOpenPicker(meal);
                }}
                className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-xs font-semibold text-white flex items-center gap-1 shrink-0 active:scale-95 transition-transform whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat
              </button>
            )}

            {toast.undoEntry && (
              <button
                type="button"
                onClick={handleUndoDelete}
                className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-xs font-semibold text-white flex items-center gap-1 shrink-0 active:scale-95 transition-transform whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Urungkan
              </button>
            )}
          </div>
        )}
      </div>

      {/* Floating Light Glass Pill Navigation Bar */}
      <FloatingNavBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenFoodPicker={() => handleOpenPicker()}
      />

      {/* Rakit Piringmu Multi-Select Bottom Sheet */}
      <FoodPickerSheet
        isOpen={isPickerOpen}
        initialMealTime={pickerMealTime}
        customFoods={customFoods}
        favoriteFoodIds={favoriteFoodIds}
        onToggleFavorite={handleToggleFavorite}
        onAddCustomFood={handleAddCustomFood}
        onClose={() => setIsPickerOpen(false)}
        onSavePlate={handleSavePlate}
      />

      {/* Nutrition Detail & Portion Edit Bottom Sheet */}
      <EntryDetailSheet
        entry={selectedEntry}
        onClose={() => setSelectedEntryId(null)}
        onUpdateMultiplier={handleUpdateMultiplier}
        onUpdateMealTime={handleUpdateMealTime}
        onDelete={handleDeleteEntry}
      />

      {/* Exclusive Super Admin Frosted-Glass Modal (Strictly Invisible to Regular Users) */}
      {isSuperAdmin && (
        <AdminExportModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          users={adminUsers}
          allMeals={adminMeals}
          allWeights={adminWeights}
          hydrationMap={hydrationMap}
          activeUserName={activeUser.name}
          activeUserEmail={activeUser.email || ''}
          onOpenUnifiedTable={() => {
            setIsAdminModalOpen(false);
            setActiveTab('admin');
          }}
          onNotify={(message) => showToast({ message })}
        />
      )}
    </div>
  );
}
