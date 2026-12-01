import { useMemo, useState } from 'react';
import { Calculator, Check, Scale } from 'lucide-react';
import type { TdeeProfile } from '../types';
import { getMacroTargets } from '../utils/storage';

interface TdeeCalculatorCardProps {
  profile: TdeeProfile;
  latestWeightKg?: number | null;
  currentTargetCalories: number;
  onChangeProfile: (next: TdeeProfile) => void;
  onApplyTarget: (recommendedCalories: number) => void;
}

const ACTIVITY_OPTIONS: { value: TdeeProfile['activityLevel']; label: string; desc: string }[] = [
  { value: 1.2, label: 'Sedenter (1.2x)', desc: 'Kerja duduk, jarang olahraga' },
  { value: 1.375, label: 'Ringan (1.375x)', desc: 'Olahraga ringan 1–3x/minggu' },
  { value: 1.55, label: 'Sedang (1.55x)', desc: 'Olahraga rutin 3–5x/minggu' },
  { value: 1.725, label: 'Aktif (1.725x)', desc: 'Latihan intens 6–7x/minggu' },
  { value: 1.9, label: 'Sangat Aktif (1.9x)', desc: 'Pekerjaan fisik berat / atlet' },
];

const GOAL_OPTIONS: {
  value: TdeeProfile['goal'];
  label: string;
  deltaLabel: string;
  delta: number;
}[] = [
  { value: 'cut', label: 'Turun Berat', deltaLabel: '-400 kkal', delta: -400 },
  { value: 'maintain', label: 'Pertahankan', deltaLabel: 'Seimbang', delta: 0 },
  { value: 'bulk', label: 'Naik Otot', deltaLabel: '+300 kkal', delta: 300 },
];

export function TdeeCalculatorCard({
  profile,
  latestWeightKg,
  currentTargetCalories,
  onChangeProfile,
  onApplyTarget,
}: TdeeCalculatorCardProps) {
  const [justApplied, setJustApplied] = useState(false);

  const calculation = useMemo(() => {
    const safeAge = Math.max(12, Math.min(95, Number(profile.age) || 25));
    const safeWeight = Math.max(30, Math.min(220, Number(profile.weightKg) || 65));
    const safeHeight = Math.max(120, Math.min(230, Number(profile.heightCm) || 170));

    // Mifflin-St Jeor Formula
    const bmrRaw =
      profile.gender === 'male'
        ? 10 * safeWeight + 6.25 * safeHeight - 5 * safeAge + 5
        : 10 * safeWeight + 6.25 * safeHeight - 5 * safeAge - 161;

    const bmr = Math.round(bmrRaw);
    const tdee = Math.round(bmrRaw * profile.activityLevel);
    const goalDelta =
      GOAL_OPTIONS.find((g) => g.value === profile.goal)?.delta ?? 0;

    // Round to nearest 50 kcal and clamp to slider range [1200, 3500]
    const recommendedRaw = Math.round((tdee + goalDelta) / 50) * 50;
    const recommendedCalories = Math.max(1200, Math.min(3500, recommendedRaw));
    const macros = getMacroTargets(recommendedCalories);

    return {
      bmr,
      tdee,
      recommendedCalories,
      macros,
    };
  }, [profile]);

  const handleApply = () => {
    onApplyTarget(calculation.recommendedCalories);
    setJustApplied(true);
    window.setTimeout(() => setJustApplied(false), 1800);
  };

  const canSyncLatestWeight =
    typeof latestWeightKg === 'number' &&
    Number.isFinite(latestWeightKg) &&
    Math.abs(latestWeightKg - profile.weightKg) >= 0.1;

  return (
    <section
      aria-label="Kalkulator TDEE Otomatis"
      className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-200/90 to-sky-200/90 border border-white/95 flex items-center justify-center shrink-0 shadow-xs">
            <Calculator className="w-5 h-5 text-slate-800" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              Rumus Mifflin-St Jeor
            </p>
            <h3 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 mt-0.5">
              Kalkulator TDEE &amp; Makro Otomatis
            </h3>
          </div>
        </div>
      </div>

      {/* Gender Segmented Switch */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-900/6 border border-white/80">
        {(['male', 'female'] as const).map((g) => {
          const active = profile.gender === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => onChangeProfile({ ...profile, gender: g })}
              className={`min-h-[42px] rounded-xl text-xs font-semibold transition-all ios-transition active:scale-[0.98] ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {g === 'male' ? 'Pria' : 'Wanita'}
            </button>
          );
        })}
      </div>

      {/* Numeric Inputs: Age, Weight, Height */}
      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label
            htmlFor="tdee-age"
            className="block text-[11px] font-semibold text-slate-600 mb-1"
          >
            Usia (thn)
          </label>
          <input
            id="tdee-age"
            type="number"
            inputMode="numeric"
            min={12}
            max={95}
            value={profile.age}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                age: Math.max(0, Number(e.target.value)),
              })
            }
            className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
          />
        </div>

        <div>
          <label
            htmlFor="tdee-weight"
            className="block text-[11px] font-semibold text-slate-600 mb-1"
          >
            Berat (kg)
          </label>
          <input
            id="tdee-weight"
            type="number"
            inputMode="decimal"
            step="0.5"
            min={30}
            max={220}
            value={profile.weightKg}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                weightKg: Math.max(0, Number(e.target.value)),
              })
            }
            className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
          />
        </div>

        <div>
          <label
            htmlFor="tdee-height"
            className="block text-[11px] font-semibold text-slate-600 mb-1"
          >
            Tinggi (cm)
          </label>
          <input
            id="tdee-height"
            type="number"
            inputMode="numeric"
            min={120}
            max={230}
            value={profile.heightCm}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                heightCm: Math.max(0, Number(e.target.value)),
              })
            }
            className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
          />
        </div>
      </div>

      {canSyncLatestWeight && (
        <button
          type="button"
          onClick={() =>
            onChangeProfile({ ...profile, weightKg: Number(latestWeightKg.toFixed(1)) })
          }
          className="w-full min-h-[38px] px-3 rounded-xl bg-sky-50/90 hover:bg-sky-100/80 border border-sky-200/80 text-sky-800 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
        >
          <Scale className="w-3.5 h-3.5" />
          Gunakan berat terakhir tercatat ({latestWeightKg.toFixed(1)} kg)
        </button>
      )}

      {/* Activity Level Select */}
      <div>
        <label
          htmlFor="tdee-activity"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Tingkat Aktivitas Harian
        </label>
        <select
          id="tdee-activity"
          value={profile.activityLevel}
          onChange={(e) =>
            onChangeProfile({
              ...profile,
              activityLevel: Number(e.target.value) as TdeeProfile['activityLevel'],
            })
          }
          className="w-full h-11 px-3.5 rounded-xl ios-glass-input text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
        >
          {ACTIVITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label} — {opt.desc}
            </option>
          ))}
        </select>
      </div>

      {/* Goal Selector */}
      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          Tujuan Program
        </span>
        <div className="grid grid-cols-3 gap-2">
          {GOAL_OPTIONS.map((g) => {
            const active = profile.goal === g.value;
            return (
              <button
                key={g.value}
                type="button"
                onClick={() => onChangeProfile({ ...profile, goal: g.value })}
                className={`min-h-[54px] px-2.5 py-2 rounded-2xl text-center border transition-all ios-transition active:scale-95 ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                    : 'bg-white/65 border-white/95 text-slate-800 hover:bg-white'
                }`}
              >
                <div className="text-xs font-semibold">{g.label}</div>
                <div
                  className={`font-mono-num text-[10px] mt-0.5 ${
                    active ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                >
                  {g.deltaLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Calculation Output */}
      <div className="rounded-2xl bg-white/75 border border-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-900/8">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              Rekomendasi Target Harian
            </div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 mt-0.5">
              {calculation.recommendedCalories.toLocaleString('id-ID')}{' '}
              <span className="text-xs font-medium text-slate-500">kkal</span>
            </div>
          </div>

          <div className="text-right font-mono-num text-[11px] text-slate-600 space-y-0.5">
            <div>
              BMR: <strong className="text-slate-900">{calculation.bmr}</strong>
            </div>
            <div>
              TDEE: <strong className="text-slate-900">{calculation.tdee}</strong>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-sky-50/85 border border-sky-100 py-2 px-1.5">
            <div className="font-mono-num text-sm font-bold text-sky-700">
              {calculation.macros.carbs}g
            </div>
            <div className="text-[10px] text-slate-600">Karbohidrat</div>
          </div>
          <div className="rounded-xl bg-emerald-50/85 border border-emerald-100 py-2 px-1.5">
            <div className="font-mono-num text-sm font-bold text-emerald-700">
              {calculation.macros.protein}g
            </div>
            <div className="text-[10px] text-slate-600">Protein</div>
          </div>
          <div className="rounded-xl bg-amber-50/85 border border-amber-100 py-2 px-1.5">
            <div className="font-mono-num text-sm font-bold text-amber-700">
              {calculation.macros.fat}g
            </div>
            <div className="text-[10px] text-slate-600">Lemak</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleApply}
          className={`w-full min-h-[46px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all ios-transition ${
            justApplied
              ? 'bg-emerald-600 text-white'
              : currentTargetCalories === calculation.recommendedCalories
                ? 'bg-slate-800 text-white'
                : 'bg-gradient-to-r from-emerald-500 to-sky-500 text-white shadow-sky-500/20'
          }`}
        >
          {justApplied ? (
            <>
              <Check className="w-4 h-4" />
              Target Harian Diperbarui ({calculation.recommendedCalories.toLocaleString('id-ID')} kkal)
            </>
          ) : currentTargetCalories === calculation.recommendedCalories ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              Sudah Sesuai Target Harian Saat Ini
            </>
          ) : (
            <span>
              Terapkan ke Target Harian ({calculation.recommendedCalories.toLocaleString('id-ID')} kkal)
            </span>
          )}
        </button>
      </div>
    </section>
  );
}
