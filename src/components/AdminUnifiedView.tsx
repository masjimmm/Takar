import { useMemo, useState } from 'react';
import {
  Calendar,
  FileCode2,
  Flame,
  Scale,
  Search,
  ShieldCheck,
  Users,
  Utensils,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { FOOD_CATEGORIES, MEAL_TIMES } from '../data/foods';
import type {
  CloudMealRecord,
  CloudUserProfile,
  CloudWeightRecord,
  MealTime,
  SheetSyncRow,
} from '../types';
import { getDateKey, getLastNDaysKeys } from '../utils/storage';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';

interface AdminUnifiedViewProps {
  googleUser: User | null;
  hasGoogleToken: boolean;
  isGoogleSigningIn: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onGoogleTokenExpired: () => void;
  users: CloudUserProfile[];
  allMeals: CloudMealRecord[];
  allWeights: CloudWeightRecord[];
  onOpenAdminModal: () => void;
  onNotify: (message: string) => void;
}

type DateFilterMode = 'all' | 'today' | '7days' | 'custom';

function toSheetRow(record: CloudMealRecord): SheetSyncRow {
  const mealLabel =
    MEAL_TIMES.find((m) => m.id === record.mealTime)?.label ?? record.mealTime;
  const catLabel =
    FOOD_CATEGORIES.find((c) => c.id === record.category)?.label ?? record.category;

  return {
    Timestamp: record.loggedAt,
    Nama_User: record.userName,
    Tanggal: record.dateKey,
    Sesi_Makan: mealLabel,
    Nama_Menu: record.name,
    Kategori: catLabel,
    Porsi: `${record.multiplier}x (${record.portion})`,
    Kalori: Math.round(record.calories),
    Protein: Number(record.protein.toFixed(1)),
    Karbohidrat: Number(record.carbs.toFixed(1)),
    Lemak: Number(record.fat.toFixed(1)),
  };
}

function formatTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

export function AdminUnifiedView({
  googleUser,
  hasGoogleToken,
  isGoogleSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onGoogleTokenExpired,
  users,
  allMeals,
  allWeights,
  onOpenAdminModal,
  onNotify,
}: AdminUnifiedViewProps) {
  const todayKey = useMemo(() => getDateKey(new Date()), []);
  const last7Set = useMemo(() => new Set(getLastNDaysKeys(7)), []);

  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterMode>('all');
  const [customDate, setCustomDate] = useState<string>(todayKey);
  const [mealFilter, setMealFilter] = useState<'all' | MealTime>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Latest weight map per userId
  const latestWeightByUser = useMemo(() => {
    const map = new Map<string, CloudWeightRecord>();
    for (const w of allWeights) {
      if (!map.has(w.userId)) {
        map.set(w.userId, w);
      }
    }
    return map;
  }, [allWeights]);

  // Per-user stats (today's kcal + total entries)
  const userStats = useMemo(() => {
    const map = new Map<string, { todayCalories: number; totalEntries: number }>();
    for (const m of allMeals) {
      const prev = map.get(m.userId) ?? { todayCalories: 0, totalEntries: 0 };
      prev.totalEntries += 1;
      if (m.dateKey === todayKey) {
        prev.todayCalories += m.calories;
      }
      map.set(m.userId, prev);
    }
    return map;
  }, [allMeals, todayKey]);

  const filteredMeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMeals.filter((m) => {
      if (selectedUserId !== 'all' && m.userId !== selectedUserId) return false;
      if (dateFilter === 'today' && m.dateKey !== todayKey) return false;
      if (dateFilter === '7days' && !last7Set.has(m.dateKey)) return false;
      if (dateFilter === 'custom' && m.dateKey !== customDate) return false;
      if (mealFilter !== 'all' && m.mealTime !== mealFilter) return false;
      if (q.length > 0) {
        const hay = `${m.userName} ${m.userEmail} ${m.name} ${m.portion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allMeals,
    selectedUserId,
    dateFilter,
    todayKey,
    last7Set,
    customDate,
    mealFilter,
    searchQuery,
  ]);

  const todayMealsCount = useMemo(
    () => allMeals.filter((m) => m.dateKey === todayKey).length,
    [allMeals, todayKey]
  );

  const filteredTotals = useMemo(
    () =>
      filteredMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + m.calories,
          protein: acc.protein + m.protein,
          carbs: acc.carbs + m.carbs,
          fat: acc.fat + m.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [filteredMeals]
  );

  const filteredSheetRows = useMemo(
    () => filteredMeals.map(toSheetRow),
    [filteredMeals]
  );
  const allUnifiedSheetRows = useMemo(
    () => allMeals.map(toSheetRow),
    [allMeals]
  );

  return (
    <div className="space-y-5">
      {/* Admin Hero Header Card */}
      <section
        aria-label="Ringkasan Data Terpadu Admin"
        className="ios-glass-strong rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-md shadow-slate-900/15">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-700">
                Sinkronisasi Otomatis Real-Time · {googleUser?.email}
              </p>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 mt-0.5">
                Data Terpadu Admin
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Semua akun dan catatan kalori pengguna yang masuk dengan Google langsung muncul di
                sini secara otomatis.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAdminModal}
            className="min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-md shadow-slate-900/15 shrink-0 whitespace-nowrap active:scale-95 transition-all ios-transition"
          >
            <FileCode2 className="w-4 h-4 text-sky-300" />
            <span>Export Apps Script &amp; Excel</span>
          </button>
        </div>

        {/* 4 Clean KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white/70 border border-white/95 p-3.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Total Pengguna</span>
              <Users className="w-4 h-4 text-sky-600" />
            </div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1.5">
              {users.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Akun tersinkron</div>
          </div>

          <div className="rounded-2xl bg-white/70 border border-white/95 p-3.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Input Hari Ini</span>
              <Calendar className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1.5">
              {todayMealsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{todayKey}</div>
          </div>

          <div className="rounded-2xl bg-white/70 border border-white/95 p-3.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Total Catatan</span>
              <Utensils className="w-4 h-4 text-violet-600" />
            </div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1.5">
              {allMeals.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Seluruh periode</div>
          </div>

          <div className="rounded-2xl bg-white/70 border border-white/95 p-3.5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span>Kalori Terfilter</span>
              <Flame className="w-4 h-4 text-amber-600" />
            </div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 mt-1.5">
              {Math.round(filteredTotals.calories).toLocaleString('id-ID')}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              kkal ({filteredMeals.length} item)
            </div>
          </div>
        </div>
      </section>

      {/* Registered Users Overview & Quick Filter */}
      <section
        aria-label="Daftar Pengguna Terdaftar"
        className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Pengguna Terdaftar ({users.length})
            </h3>
            <p className="text-xs text-slate-500">
              Pilih pengguna untuk memfilter catatan makan di tabel terpadu
            </p>
          </div>
          {selectedUserId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedUserId('all')}
              className="min-h-[38px] px-3 rounded-xl bg-white/80 hover:bg-white border border-white text-xs font-semibold text-sky-700 active:scale-95 transition-all"
            >
              Tampilkan Semua
            </button>
          )}
        </div>

        {users.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Belum ada pengguna lain yang masuk menggunakan Google.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {users.map((u) => {
              const stat = userStats.get(u.uid) ?? { todayCalories: 0, totalEntries: 0 };
              const weight = latestWeightByUser.get(u.uid);
              const isSelected = selectedUserId === u.uid;
              const pct = Math.min(
                100,
                Math.round((stat.todayCalories / Math.max(1, u.targetCalories)) * 100)
              );

              return (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => setSelectedUserId(isSelected ? 'all' : u.uid)}
                  className={`text-left rounded-2xl p-3.5 border transition-all ios-transition active:scale-[0.98] ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-md'
                      : 'bg-white/70 hover:bg-white/90 text-slate-800 border-white/95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{u.displayName}</div>
                      <div
                        className={`text-[11px] truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {u.email}
                      </div>
                    </div>
                    <span
                      className={`font-mono-num text-xs font-semibold shrink-0 ${
                        isSelected ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      {stat.totalEntries} log
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={isSelected ? 'text-slate-300' : 'text-slate-500'}>
                        Hari ini
                      </span>
                      <span className="font-mono-num font-semibold">
                        {Math.round(stat.todayCalories).toLocaleString('id-ID')} /{' '}
                        {u.targetCalories.toLocaleString('id-ID')} kkal
                      </span>
                    </div>
                    <div
                      className={`h-1.5 rounded-full overflow-hidden ${
                        isSelected ? 'bg-white/20' : 'bg-slate-200/80'
                      }`}
                    >
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
                      />
                    </div>
                  </div>

                  {weight && (
                    <div
                      className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[11px] ${
                        isSelected
                          ? 'border-white/15 text-slate-300'
                          : 'border-slate-900/6 text-slate-500'
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        <Scale className="w-3 h-3" />
                        Berat terakhir
                      </span>
                      <span className="font-mono-num font-semibold">
                        {weight.weightKg.toFixed(1)} kg ({weight.dateKey})
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Unified Meal Feed Table with Search & Filters */}
      <section
        aria-label="Tabel Catatan Kalori Terpadu"
        className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Jurnal Kalori Semua Pengguna ({filteredMeals.length} catatan)
            </h3>
            <p className="text-xs text-slate-500">
              Total makro terfilter: Karbo {Math.round(filteredTotals.carbs)}g · Protein{' '}
              {Math.round(filteredTotals.protein)}g · Lemak {Math.round(filteredTotals.fat)}g
            </p>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama pengguna, email, atau menu..."
              className="w-full h-11 pl-10 pr-3 rounded-2xl ios-glass-input text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter rentang tanggal"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilterMode)}
              className="w-full h-11 px-3 rounded-2xl ios-glass-input text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
            >
              <option value="all">Semua Tanggal</option>
              <option value="today">Hari Ini ({todayKey})</option>
              <option value="7days">7 Hari Terakhir</option>
              <option value="custom">Pilih Tanggal...</option>
            </select>
          </div>

          {dateFilter === 'custom' ? (
            <div className="sm:col-span-2">
              <input
                type="date"
                aria-label="Tanggal spesifik"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="w-full h-11 px-3 rounded-2xl ios-glass-input font-mono-num text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
              />
            </div>
          ) : null}

          <div className={dateFilter === 'custom' ? 'sm:col-span-2' : 'sm:col-span-4'}>
            <select
              aria-label="Filter sesi makan"
              value={mealFilter}
              onChange={(e) => setMealFilter(e.target.value as 'all' | MealTime)}
              className="w-full h-11 px-3 rounded-2xl ios-glass-input text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
            >
              <option value="all">Semua Sesi Makan</option>
              {MEAL_TIMES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Data Table */}
        {filteredMeals.length === 0 ? (
          <div className="rounded-2xl bg-white/55 border border-white/90 py-10 px-4 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada catatan yang cocok dengan filter
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Saat pengguna menambahkan makanan di Takar, catatan mereka langsung tampil otomatis di
              sini.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/65 border border-white/95 overflow-hidden">
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-white/95 backdrop-blur-md border-b border-slate-900/10 text-slate-500">
                  <tr>
                    <th className="py-3 px-3.5 font-semibold whitespace-nowrap">Tanggal & Jam</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Pengguna</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Sesi</th>
                    <th className="py-3 px-3 font-semibold">Menu & Porsi</th>
                    <th className="py-3 px-3 text-right font-semibold whitespace-nowrap">Kalori</th>
                    <th className="py-3 px-3.5 text-right font-semibold whitespace-nowrap">
                      K / P / L (g)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/6 text-slate-700">
                  {filteredMeals.map((m) => {
                    const mealLabel =
                      MEAL_TIMES.find((t) => t.id === m.mealTime)?.label ?? m.mealTime;
                    return (
                      <tr key={m.id} className="hover:bg-white/75 transition-colors">
                        <td className="py-2.5 px-3.5 font-mono-num whitespace-nowrap">
                          <div className="font-semibold text-slate-800">{m.dateKey}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatTimeShort(m.loggedAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-[170px]">
                          <div className="font-semibold text-slate-900 truncate">{m.userName}</div>
                          <div className="text-[11px] text-slate-500 truncate">{m.userEmail}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                          {mealLabel}
                        </td>
                        <td className="py-2.5 px-3 min-w-[160px]">
                          <div className="font-semibold text-slate-900">{m.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {m.multiplier}x · {m.portion}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-slate-900 whitespace-nowrap">
                          {Math.round(m.calories)} kkal
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono-num text-[11px] text-slate-600 whitespace-nowrap">
                          <span className="text-sky-700 font-semibold">{Math.round(m.carbs)}</span>
                          {' / '}
                          <span className="text-emerald-700 font-semibold">
                            {Math.round(m.protein)}
                          </span>
                          {' / '}
                          <span className="text-amber-700 font-semibold">{Math.round(m.fat)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Unified Admin Google Sheets Sync (Google Drive & Sheets) */}
      <GoogleSheetsPanel
        googleUser={googleUser}
        hasGoogleToken={hasGoogleToken}
        isSigningIn={isGoogleSigningIn}
        onGoogleSignIn={onGoogleSignIn}
        onGoogleSignOut={onGoogleSignOut}
        onTokenExpired={onGoogleTokenExpired}
        ownerLabel="Data Terpadu Admin"
        primaryRows={filteredSheetRows}
        primaryScopeLabel="Data Terfilter"
        secondaryRows={allUnifiedSheetRows}
        secondaryScopeLabel="Semua Data Terpadu"
        onNotify={onNotify}
      />
    </div>
  );
}
