import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { MacroTotals } from '../types';
import { getMacroTargets } from '../utils/storage';

interface CalorieRingCardProps {
  totals: MacroTotals;
  targetCalories: number;
  selectedDateLabel: string;
}

export function CalorieRingCard({
  totals,
  targetCalories,
  selectedDateLabel,
}: CalorieRingCardProps) {
  const macroTargets = getMacroTargets(targetCalories);
  const remaining = targetCalories - totals.calories;
  const isOver = remaining < 0;
  const rawPct = targetCalories > 0 ? (totals.calories / targetCalories) * 100 : 0;
  const clampedPct = Math.min(Math.max(rawPct, 0), 100);
  const isNearLimit = !isOver && rawPct >= 90;

  const animatedCenterValue = useAnimatedNumber(Math.abs(remaining));
  const animatedConsumed = useAnimatedNumber(totals.calories);
  const animatedCarbs = useAnimatedNumber(totals.carbs);
  const animatedProtein = useAnimatedNumber(totals.protein);
  const animatedFat = useAnimatedNumber(totals.fat);

  const size = 216;
  const strokeWidth = 15;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  const ringGradientId = isOver
    ? 'ring-over'
    : isNearLimit
      ? 'ring-warn'
      : 'ring-ok';

  const statusText = isOver
    ? 'Melebihi target'
    : isNearLimit
      ? 'Mendekati batas'
      : totals.calories === 0
        ? 'Belum ada catatan'
        : 'Sisa kalori harian';

  const statusColorClass = isOver
    ? 'text-rose-600'
    : isNearLimit
      ? 'text-amber-600'
      : 'text-emerald-700';

  const macros = [
    {
      key: 'carbs',
      label: 'Karbohidrat',
      value: animatedCarbs,
      target: macroTargets.carbs,
      barClass: 'from-sky-500 to-cyan-400',
      pct: Math.min((totals.carbs / Math.max(macroTargets.carbs, 1)) * 100, 100),
    },
    {
      key: 'protein',
      label: 'Protein',
      value: animatedProtein,
      target: macroTargets.protein,
      barClass: 'from-emerald-500 to-teal-400',
      pct: Math.min((totals.protein / Math.max(macroTargets.protein, 1)) * 100, 100),
    },
    {
      key: 'fat',
      label: 'Lemak',
      value: animatedFat,
      target: macroTargets.fat,
      barClass: 'from-amber-500 to-orange-400',
      pct: Math.min((totals.fat / Math.max(macroTargets.fat, 1)) * 100, 100),
    },
  ];

  return (
    <section
      aria-label="Ringkasan Kalori Harian"
      className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
    >
      <div className="flex items-baseline justify-between gap-2 mb-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {selectedDateLabel}
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
            Ringkasan Kalori
          </h2>
        </div>
        <div className="text-right">
          <span className="font-mono-num text-sm font-semibold text-slate-800">
            {Math.round(rawPct)}%
          </span>
          <span className="text-xs text-slate-500 ml-1">terisi</span>
        </div>
      </div>

      {/* Circular Progress Ring */}
      <div className="flex flex-col items-center justify-center py-2">
        <div
          className="relative flex items-center justify-center"
          style={{ width: size, height: size }}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="-rotate-90 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ring-ok" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#0EA5E9" />
              </linearGradient>
              <linearGradient id="ring-warn" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#F97316" />
              </linearGradient>
              <linearGradient id="ring-over" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F43F5E" />
                <stop offset="100%" stopColor="#E11D48" />
              </linearGradient>
            </defs>

            {/* Light Glass Track */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="rgba(15, 23, 42, 0.08)"
              strokeWidth={strokeWidth}
            />

            {/* Animated Progress Arc */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={`url(#${ringGradientId})`}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 620ms cubic-bezier(0.32, 0.72, 0, 1)',
                filter: isOver
                  ? 'drop-shadow(0 4px 10px rgba(244, 63, 94, 0.28))'
                  : 'drop-shadow(0 4px 10px rgba(14, 165, 233, 0.25))',
              }}
            />
          </svg>

          {/* Center Numeric Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className={`text-xs font-semibold ${statusColorClass}`}>
              {statusText}
            </span>
            <div className="font-mono-num text-[2.45rem] leading-none font-semibold tracking-tight text-slate-900 mt-1.5">
              {isOver ? '+' : ''}
              {Math.round(animatedCenterValue).toLocaleString('id-ID')}
            </div>
            <span className="text-xs text-slate-500 mt-1">kkal</span>
          </div>
        </div>

        {/* Clean Unboxed Calorie Summary Line */}
        <div className="flex items-center justify-center gap-3 text-xs sm:text-sm text-slate-600 mt-4">
          <span>
            Masuk{' '}
            <strong className="font-mono-num font-semibold text-slate-900">
              {Math.round(animatedConsumed).toLocaleString('id-ID')}
            </strong>{' '}
            kkal
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            Target{' '}
            <strong className="font-mono-num font-semibold text-slate-900">
              {targetCalories.toLocaleString('id-ID')}
            </strong>{' '}
            kkal
          </span>
        </div>
      </div>

      {/* Hairline Divider */}
      <div className="h-px bg-slate-900/8 my-5" />

      {/* Macro Nutrition Bars */}
      <div className="grid grid-cols-3 gap-3.5 sm:gap-4">
        {macros.map((m) => (
          <div key={m.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-1 mb-1.5">
              <span className="text-xs font-semibold text-slate-600 truncate">
                {m.label}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900/8 overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${m.barClass}`}
                style={{
                  width: `${m.pct}%`,
                  transition: 'width 520ms cubic-bezier(0.32, 0.72, 0, 1)',
                }}
              />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 font-mono-num text-xs">
              <span className="font-semibold text-slate-900">
                {m.value.toFixed(0)}g
              </span>
              <span className="text-slate-500 text-[11px]">
                /{m.target}g
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
