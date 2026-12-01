import { Bell, Cloud, RotateCcw } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { TdeeProfile, WeightEntry } from '../types';
import { getMacroTargets } from '../utils/storage';
import { GoogleSignInButton } from './GoogleSheetsPanel';
import { TdeeCalculatorCard } from './TdeeCalculatorCard';
import { WeightTrendCard } from './WeightTrendCard';

interface TargetSettingsViewProps {
  targetCalories: number;
  userName: string;
  onChangeTarget: (nextTarget: number) => void;
  onResetSelectedDay: () => void;
  selectedDateLabel: string;
  selectedDayItemCount: number;
  mealReminderEnabled: boolean;
  onToggleMealReminder: (enabled: boolean) => void;
  onPreviewMealReminder: () => void;
  weightEntries: WeightEntry[];
  onSaveWeight: (dateKey: string, weightKg: number) => void;
  onDeleteWeight: (dateKey: string) => void;
  tdeeProfile: TdeeProfile;
  onChangeTdeeProfile: (next: TdeeProfile) => void;
  onApplyTdeeTarget: (recommendedCalories: number) => void;
  googleUser: User | null;
  isGoogleSigningIn: boolean;
  onConnectGoogleAccount: () => Promise<void>;
}

const PRESETS = [
  { label: 'Defisit Ringan', value: 1600 },
  { label: 'Seimbang', value: 2000 },
  { label: 'Aktif', value: 2400 },
  { label: 'Surplus', value: 2800 },
];

export function TargetSettingsView({
  targetCalories,
  userName,
  onChangeTarget,
  onResetSelectedDay,
  selectedDateLabel,
  selectedDayItemCount,
  mealReminderEnabled,
  onToggleMealReminder,
  onPreviewMealReminder,
  weightEntries,
  onSaveWeight,
  onDeleteWeight,
  tdeeProfile,
  onChangeTdeeProfile,
  onApplyTdeeTarget,
  googleUser,
  isGoogleSigningIn,
  onConnectGoogleAccount,
}: TargetSettingsViewProps) {
  const animatedTarget = useAnimatedNumber(targetCalories, 220);
  const macros = getMacroTargets(targetCalories);
  const isCloudSynced = Boolean(googleUser && googleUser.emailVerified);
  const latestWeightKg =
    weightEntries.length > 0
      ? weightEntries[weightEntries.length - 1].weightKg
      : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Column: Calorie Target Slider + Meal Reminder Switch */}
      <div className="lg:col-span-6 space-y-4">
        <section
          aria-label="Pengaturan Target Kalori Harian"
          className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
        >
          <p className="text-xs font-medium text-slate-500">
            Target Harian · {userName}
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
            Atur Kebutuhan Kalori
          </h2>

          <div className="mt-6 text-center">
            <div className="font-mono-num text-5xl font-semibold tracking-tight text-slate-900">
              {Math.round(animatedTarget).toLocaleString('id-ID')}
            </div>
            <p className="text-xs text-slate-500 mt-1">kkal per hari</p>
          </div>

          <div className="mt-7">
            <input
              type="range"
              min={1200}
              max={3500}
              step={50}
              value={targetCalories}
              onChange={(e) => onChangeTarget(Number(e.target.value))}
              aria-label="Slider target kalori harian"
              className="ios-slider"
            />
            <div className="flex justify-between font-mono-num text-[11px] text-slate-500 mt-2">
              <span>1.200 kkal</span>
              <span>2.000 kkal</span>
              <span>3.500 kkal</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRESETS.map((preset) => {
              const active = targetCalories === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onChangeTarget(preset.value)}
                  className={`min-h-[56px] px-3 py-2.5 rounded-2xl text-left border transition-all ios-transition active:scale-95 ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white shadow-md'
                      : 'bg-white/65 border-white/90 text-slate-800 hover:bg-white shadow-xs'
                  }`}
                >
                  <div className="font-mono-num text-sm font-semibold">
                    {preset.value.toLocaleString('id-ID')}
                  </div>
                  <div
                    className={`text-[11px] truncate mt-0.5 ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {preset.label}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-6 pt-5 border-t border-slate-900/8">
            <p className="text-xs font-semibold text-slate-600 mb-3">
              Rekomendasi Makro Otomatis (50% Karbo · 25% Protein · 25% Lemak)
            </p>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="py-3 px-2 rounded-2xl bg-white/65 border border-white/90">
                <div className="font-mono-num text-lg font-semibold text-sky-600">
                  {macros.carbs}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Karbohidrat</div>
              </div>
              <div className="py-3 px-2 rounded-2xl bg-white/65 border border-white/90">
                <div className="font-mono-num text-lg font-semibold text-emerald-600">
                  {macros.protein}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Protein</div>
              </div>
              <div className="py-3 px-2 rounded-2xl bg-white/65 border border-white/90">
                <div className="font-mono-num text-lg font-semibold text-amber-600">
                  {macros.fat}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Lemak</div>
              </div>
            </div>
          </div>
        </section>

        {/* Automatic TDEE & Macro Calculator */}
        <TdeeCalculatorCard
          profile={tdeeProfile}
          latestWeightKg={latestWeightKg}
          currentTargetCalories={targetCalories}
          onChangeProfile={onChangeTdeeProfile}
          onApplyTarget={onApplyTdeeTarget}
        />

        {/* Smart Meal Reminder Switch Card */}
        <section
          aria-label="Pengingat Makan Cerdas"
          className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-200/80 to-emerald-200/80 border border-white/90 flex items-center justify-center shrink-0 shadow-xs">
                <Bell className="w-5 h-5 text-slate-800" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span>Pengingat Makan</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-semibold ${
                      mealReminderEnabled ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {mealReminderEnabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <h3 className="text-[15px] font-semibold text-slate-800 mt-0.5">
                  Notifikasi Jam Makan Standar
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-1">
                  Menampilkan toast pengingat cerdas saat jam makan tiba jika sesi makan tersebut
                  belum tercatat.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={mealReminderEnabled}
              aria-label="Aktifkan pengingat jam makan"
              onClick={() => onToggleMealReminder(!mealReminderEnabled)}
              className="min-w-[56px] min-h-[44px] flex items-center justify-end shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 rounded-full"
            >
              <span
                className={`relative inline-flex h-[32px] w-[54px] items-center rounded-full p-1 transition-colors duration-300 ios-transition border ${
                  mealReminderEnabled
                    ? 'bg-emerald-500 border-emerald-600/40'
                    : 'bg-slate-300/85 border-white/80'
                }`}
              >
                <span
                  style={{
                    transform: mealReminderEnabled
                      ? 'translate3d(22px, 0, 0)'
                      : 'translate3d(0, 0, 0)',
                    transition: 'transform 280ms cubic-bezier(0.32, 0.72, 0, 1)',
                  }}
                  className="inline-block h-[24px] w-[24px] rounded-full bg-white shadow-md"
                />
              </span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-900/8 flex items-center justify-between gap-2 flex-wrap">
            <div className="font-mono-num text-xs text-slate-600 flex items-center gap-2 flex-wrap">
              <span>07:00 Sarapan</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>12:00 Siang</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>19:00 Malam</span>
            </div>

            {mealReminderEnabled && (
              <button
                type="button"
                onClick={onPreviewMealReminder}
                className="min-h-[40px] px-3 rounded-xl bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-slate-800 shadow-xs active:scale-95 transition-all whitespace-nowrap"
              >
                Uji Pengingat
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Weight Trend 30 Days + Automatic Cloud Account Link (No Export/DB Settings) + Session Reset */}
      <div className="lg:col-span-6 space-y-4">
        <WeightTrendCard
          entries={weightEntries}
          onSaveWeight={onSaveWeight}
          onDeleteWeight={onDeleteWeight}
        />

        {/* If user logged in via local PIN only, offer 1-tap Google account connection for automatic cloud sync */}
        {!isCloudSynced && (
          <section
            aria-label="Hubungkan Akun Google"
            className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-3.5"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-200/80 to-indigo-200/80 border border-white/90 flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5 text-slate-800" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Mode Lokal</p>
                <h3 className="text-[15px] font-semibold text-slate-800 mt-0.5">
                  Aktifkan Sinkronisasi Akun Otomatis
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed mt-1">
                  Hubungkan akun Google agar seluruh catatan makan dan berat badanmu tersimpan
                  otomatis di cloud dan tetap aman saat berganti perangkat.
                </p>
              </div>
            </div>
            <GoogleSignInButton
              onClick={() => void onConnectGoogleAccount()}
              disabled={isGoogleSigningIn}
              label={isGoogleSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}
            />
          </section>
        )}

        {/* Clean Session Controls Card (Strictly No Export/Backup/Database Settings) */}
        <section
          aria-label="Pengaturan Jurnal Hari Ini"
          className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-4"
        >
          <div>
            <p className="text-xs font-medium text-slate-500">Jurnal Harian</p>
            <h3 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
              Atur Ulang Catatan
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
              Ingin mengulang pencatatan menu untuk tanggal yang sedang dipilih? Kamu dapat
              mengosongkan daftar makanan harian di bawah ini.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-900/8">
            <button
              type="button"
              disabled={selectedDayItemCount === 0}
              onClick={onResetSelectedDay}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-white/75 hover:bg-white disabled:opacity-45 disabled:pointer-events-none border border-white/95 text-sm font-semibold text-slate-800 flex items-center justify-between shadow-sm active:scale-[0.98] transition-all"
            >
              <span className="truncate">Kosongkan catatan {selectedDateLabel}</span>
              <RotateCcw className="w-4 h-4 shrink-0 ml-2 text-slate-500" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
