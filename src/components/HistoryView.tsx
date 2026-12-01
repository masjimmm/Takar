import { useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { DailyLogsMap } from '../types';
import {
  calculateTotals,
  formatIndonesianDate,
  getDateKey,
  getLastNDaysKeys,
  getShortDayLabel,
} from '../utils/storage';

interface HistoryViewProps {
  logs: DailyLogsMap;
  targetCalories: number;
  userName: string;
  onJumpToDate: (dateKey: string) => void;
}

type MacroKey = 'carbs' | 'protein' | 'fat';

export function HistoryView({
  logs,
  targetCalories,
  userName,
  onJumpToDate,
}: HistoryViewProps) {
  const last7Keys = useMemo(() => getLastNDaysKeys(7), []);
  const [selectedKey, setSelectedKey] = useState<string>(getDateKey(new Date()));
  const [activeMacro, setActiveMacro] = useState<MacroKey | null>(null);

  const chartData = useMemo(() => {
    return last7Keys.map((key) => {
      const entries = logs[key] ?? [];
      const totals = calculateTotals(entries);
      const label = getShortDayLabel(key);
      return {
        key,
        entries,
        totals,
        ...label,
      };
    });
  }, [last7Keys, logs]);

  const maxChartCalories = useMemo(() => {
    const peak = Math.max(
      targetCalories * 1.15,
      ...chartData.map((d) => d.totals.calories)
    );
    return Math.ceil(peak / 200) * 200;
  }, [chartData, targetCalories]);

  const stats = useMemo(() => {
    const activeDays = chartData.filter((d) => d.totals.calories > 0);
    const totalCal = activeDays.reduce((s, d) => s + d.totals.calories, 0);
    const avgCal = activeDays.length > 0 ? Math.round(totalCal / activeDays.length) : 0;
    const onTrackCount = activeDays.filter(
      (d) => d.totals.calories <= targetCalories * 1.05
    ).length;
    const totalItems = chartData.reduce((s, d) => s + d.entries.length, 0);
    return {
      avgCal,
      activeCount: activeDays.length,
      onTrackCount,
      totalItems,
    };
  }, [chartData, targetCalories]);

  // 7-day Macro Breakdown (energy contribution: 4 kcal/g carbs, 4 kcal/g protein, 9 kcal/g fat)
  const macroSummary = useMemo(() => {
    const totals = chartData.reduce(
      (acc, day) => ({
        carbs: acc.carbs + day.totals.carbs,
        protein: acc.protein + day.totals.protein,
        fat: acc.fat + day.totals.fat,
      }),
      { carbs: 0, protein: 0, fat: 0 }
    );

    const carbsKcal = totals.carbs * 4;
    const proteinKcal = totals.protein * 4;
    const fatKcal = totals.fat * 9;
    const totalMacroKcal = carbsKcal + proteinKcal + fatKcal;
    const divisor = Math.max(stats.activeCount, 1);

    const hasMacroData = totalMacroKcal > 0;
    const carbsPct = hasMacroData ? (carbsKcal / totalMacroKcal) * 100 : 0;
    const proteinPct = hasMacroData ? (proteinKcal / totalMacroKcal) * 100 : 0;
    const fatPct = hasMacroData ? Math.max(0, 100 - carbsPct - proteinPct) : 0;

    const segments: {
      key: MacroKey;
      label: string;
      grams: number;
      avgGrams: number;
      kcal: number;
      pct: number;
      color: string;
      textClass: string;
      dotClass: string;
      targetPct: string;
    }[] = [
      {
        key: 'carbs',
        label: 'Karbohidrat',
        grams: totals.carbs,
        avgGrams: totals.carbs / divisor,
        kcal: carbsKcal,
        pct: carbsPct,
        color: '#0EA5E9',
        textClass: 'text-sky-600',
        dotClass: 'bg-sky-500',
        targetPct: 'Ideal ~50%',
      },
      {
        key: 'protein',
        label: 'Protein',
        grams: totals.protein,
        avgGrams: totals.protein / divisor,
        kcal: proteinKcal,
        pct: proteinPct,
        color: '#10B981',
        textClass: 'text-emerald-600',
        dotClass: 'bg-emerald-500',
        targetPct: 'Ideal ~25%',
      },
      {
        key: 'fat',
        label: 'Lemak',
        grams: totals.fat,
        avgGrams: totals.fat / divisor,
        kcal: fatKcal,
        pct: fatPct,
        color: '#F59E0B',
        textClass: 'text-amber-600',
        dotClass: 'bg-amber-500',
        targetPct: 'Ideal ~25%',
      },
    ];

    return {
      hasMacroData,
      totalGrams: totals.carbs + totals.protein + totals.fat,
      totalMacroKcal,
      segments,
    };
  }, [chartData, stats.activeCount]);

  const focusedSegment =
    macroSummary.segments.find((s) => s.key === activeMacro) ?? null;

  const selectedDay =
    chartData.find((d) => d.key === selectedKey) ?? chartData[chartData.length - 1];

  const animatedAvg = useAnimatedNumber(stats.avgCal, 360);
  const animatedSelectedCal = useAnimatedNumber(selectedDay.totals.calories, 320);
  const animatedDonutMain = useAnimatedNumber(
    focusedSegment ? focusedSegment.pct : macroSummary.totalGrams,
    300
  );

  const targetLineBottomPct = Math.min((targetCalories / maxChartCalories) * 100, 96);

  // Donut geometry
  const donutSize = 188;
  const donutStroke = 22;
  const donutRadius = (donutSize - donutStroke - 8) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  let cumulativePct = 0;
  const donutArcs = macroSummary.segments.map((seg) => {
    const startPct = cumulativePct;
    cumulativePct += seg.pct;
    const length = (seg.pct / 100) * donutCircumference;
    const dashOffset = -(startPct / 100) * donutCircumference;
    return {
      ...seg,
      length,
      dashOffset,
    };
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Light Glass 7-Day Bar Chart Card */}
        <section
          aria-label="Grafik Kalori 7 Hari Terakhir"
          className="lg:col-span-7 ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">
                Rekap 7 Hari · {userName}
              </p>
              <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
                Grafik Asupan Harian
              </h2>
            </div>
            <div className="text-right">
              <div className="font-mono-num text-sm font-semibold text-emerald-700">
                {Math.round(animatedAvg).toLocaleString('id-ID')} kkal
              </div>
              <div className="text-[11px] text-slate-500">rata-rata hari aktif</div>
            </div>
          </div>

          {/* 7-Day Summary Strip */}
          <div className="mt-4 pt-3.5 border-t border-slate-900/8 flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            <span>
              Hari tercatat:{' '}
              <strong className="font-mono-num text-slate-900">{stats.activeCount}/7</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Sesuai target:{' '}
              <strong className="font-mono-num text-emerald-700">
                {stats.onTrackCount} hari
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Total item:{' '}
              <strong className="font-mono-num text-slate-900">{stats.totalItems}</strong>
            </span>
          </div>

          {/* Bright Glass Vertical Bar Chart */}
          <div className="mt-7 relative">
            {/* Target Dashed Reference Line */}
            <div
              style={{ bottom: `calc(${targetLineBottomPct}% + 44px)` }}
              className="absolute left-0 right-0 z-10 pointer-events-none flex items-center"
            >
              <div className="w-full border-t border-dashed border-sky-500/60" />
              <span className="ml-2 font-mono-num text-[10px] font-semibold text-sky-700 bg-white/85 border border-white px-1.5 py-0.5 rounded shadow-xs shrink-0">
                {targetCalories.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-[220px] pt-4">
              {chartData.map((day) => {
                const heightPct =
                  day.totals.calories > 0
                    ? Math.max((day.totals.calories / maxChartCalories) * 100, 6)
                    : 3;
                const isSelected = day.key === selectedDay.key;
                const isOver = day.totals.calories > targetCalories;
                const hasData = day.totals.calories > 0;

                const barStyle = !hasData
                  ? 'bg-slate-900/8 border-white/80'
                  : isOver
                    ? 'bg-gradient-to-t from-rose-500/85 to-rose-300/90 border-white/90'
                    : 'bg-gradient-to-t from-sky-500/85 to-emerald-400/90 border-white/90';

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setSelectedKey(day.key)}
                    aria-label={`${formatIndonesianDate(day.key)}: ${Math.round(day.totals.calories)} kkal`}
                    className="h-full flex flex-col items-center justify-end gap-2 group focus-visible:outline-none active:scale-95 transition-transform"
                  >
                    <span
                      className={`font-mono-num text-[10px] transition-opacity ${
                        isSelected
                          ? 'text-slate-900 font-semibold opacity-100'
                          : 'text-slate-500 opacity-85'
                      }`}
                    >
                      {hasData ? Math.round(day.totals.calories) : '—'}
                    </span>

                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        style={{
                          height: `${heightPct}%`,
                          transition: 'height 520ms cubic-bezier(0.32, 0.72, 0, 1)',
                        }}
                        className={`w-full max-w-[36px] rounded-t-xl rounded-b-md border backdrop-blur-md shadow-sm ${barStyle} ${
                          isSelected
                            ? 'ring-2 ring-slate-900/70 ring-offset-2 ring-offset-white/60'
                            : 'opacity-80 group-hover:opacity-100'
                        }`}
                      />
                    </div>

                    <div
                      className={`text-center leading-tight py-1 px-1.5 rounded-xl transition-colors ${
                        isSelected ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{day.dayName}</div>
                      <div className="font-mono-num text-[10px] opacity-80">
                        {day.dayNum}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Selected Day Visual Breakdown Card (No Download Buttons) */}
        <section
          aria-label="Detail Hari Terpilih"
          className="lg:col-span-5 ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5" />
                {formatIndonesianDate(selectedDay.key)}
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono-num text-3xl font-semibold text-slate-900">
                  {Math.round(animatedSelectedCal).toLocaleString('id-ID')}
                </span>
                <span className="text-xs text-slate-500">
                  / {targetCalories.toLocaleString('id-ID')} kkal
                </span>
              </div>
              <p
                className={`text-xs font-semibold mt-1 ${
                  selectedDay.totals.calories === 0
                    ? 'text-slate-500'
                    : selectedDay.totals.calories > targetCalories
                      ? 'text-rose-600'
                      : 'text-emerald-700'
                }`}
              >
                {selectedDay.totals.calories === 0
                  ? 'Belum ada catatan pada hari ini'
                  : selectedDay.totals.calories > targetCalories
                    ? `Melebihi target sebesar ${Math.round(selectedDay.totals.calories - targetCalories)} kkal`
                    : `Tersisa ${Math.round(targetCalories - selectedDay.totals.calories)} kkal dari target`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onJumpToDate(selectedDay.key)}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-slate-800 flex items-center gap-1 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition-all"
            >
              Buka Hari
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {/* Macro Summary */}
          <div className="grid grid-cols-3 gap-3 mt-5 py-3.5 border-y border-slate-900/8 text-center">
            <div>
              <div className="font-mono-num text-base font-semibold text-sky-600">
                {selectedDay.totals.carbs.toFixed(0)}g
              </div>
              <div className="text-[11px] text-slate-500">Karbohidrat</div>
            </div>
            <div>
              <div className="font-mono-num text-base font-semibold text-emerald-600">
                {selectedDay.totals.protein.toFixed(0)}g
              </div>
              <div className="text-[11px] text-slate-500">Protein</div>
            </div>
            <div>
              <div className="font-mono-num text-base font-semibold text-amber-600">
                {selectedDay.totals.fat.toFixed(0)}g
              </div>
              <div className="text-[11px] text-slate-500">Lemak</div>
            </div>
          </div>

          {/* Logged Food List for Selected Day */}
          <div className="mt-4">
            <h3 className="text-xs font-semibold text-slate-600 mb-2">
              Daftar Menu ({selectedDay.entries.length} item)
            </h3>
            {selectedDay.entries.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Ketuk "Buka Hari" untuk mulai mencatat makanan di tanggal ini.
              </p>
            ) : (
              <ul className="divide-y divide-slate-900/8 max-h-[260px] overflow-y-auto pr-1">
                {selectedDay.entries.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">
                        {item.name}
                        {item.multiplier !== 1 && (
                          <span className="font-mono-num text-xs text-sky-700 ml-1.5">
                            {item.multiplier}x
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{item.portion}</div>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-slate-800 shrink-0">
                      {Math.round(item.calories)} kkal
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Interactive 7-Day Macro Percentage Donut Chart */}
      <section
        aria-label="Persentase Makro Nutrisi 7 Hari Terakhir"
        className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Komposisi Energi 7 Hari Terakhir
            </p>
            <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
              Persentase Makro Nutrisi
            </h2>
          </div>
          {focusedSegment && (
            <button
              type="button"
              onClick={() => setActiveMacro(null)}
              className="min-h-[38px] px-3 rounded-xl bg-white/70 hover:bg-white border border-white/95 text-xs font-semibold text-slate-700 active:scale-95 transition-all"
            >
              Lihat Semua
            </button>
          )}
        </div>

        {!macroSummary.hasMacroData ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-slate-700">
              Belum ada data makro dalam 7 hari terakhir
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Catat makananmu untuk melihat perbandingan persentase Karbohidrat, Protein, dan Lemak.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Interactive SVG Donut Chart */}
            <div className="md:col-span-5 flex flex-col items-center justify-center">
              <div
                className="relative flex items-center justify-center"
                style={{ width: donutSize, height: donutSize }}
              >
                <svg
                  width={donutSize}
                  height={donutSize}
                  viewBox={`0 0 ${donutSize} ${donutSize}`}
                  className="-rotate-90 overflow-visible"
                  role="img"
                  aria-label="Diagram lingkaran persentase Karbohidrat, Protein, dan Lemak 7 hari terakhir"
                >
                  {/* Base Track */}
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.08)"
                    strokeWidth={donutStroke}
                  />

                  {/* Interactive Macro Segments */}
                  {donutArcs.map((arc) => {
                    const isFocused = activeMacro === arc.key;
                    const isDimmed = activeMacro !== null && !isFocused;
                    const gapTrim = arc.length > 5 ? 3 : 0;
                    const visibleLength = Math.max(arc.length - gapTrim, 0);

                    return (
                      <circle
                        key={arc.key}
                        cx={donutSize / 2}
                        cy={donutSize / 2}
                        r={donutRadius}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth={isFocused ? donutStroke + 5 : donutStroke}
                        strokeLinecap="butt"
                        strokeDasharray={`${visibleLength} ${donutCircumference}`}
                        strokeDashoffset={arc.dashOffset}
                        opacity={isDimmed ? 0.32 : 1}
                        onClick={() =>
                          setActiveMacro((curr) => (curr === arc.key ? null : arc.key))
                        }
                        className="cursor-pointer"
                        style={{
                          transition:
                            'stroke-width 280ms cubic-bezier(0.32, 0.72, 0, 1), opacity 240ms ease, stroke-dasharray 500ms cubic-bezier(0.32, 0.72, 0, 1)',
                        }}
                      />
                    );
                  })}
                </svg>

                {/* Center Interactive Readout */}
                <button
                  type="button"
                  onClick={() => setActiveMacro(null)}
                  className="absolute inset-6 rounded-full flex flex-col items-center justify-center text-center focus-visible:outline-none"
                >
                  {focusedSegment ? (
                    <>
                      <span className={`text-xs font-semibold ${focusedSegment.textClass}`}>
                        {focusedSegment.label}
                      </span>
                      <span className="font-mono-num text-3xl font-semibold text-slate-900 leading-tight mt-0.5">
                        {Math.round(animatedDonutMain)}%
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-500 mt-0.5">
                        {focusedSegment.grams.toFixed(0)}g total
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-medium text-slate-500">
                        Total 7 Hari
                      </span>
                      <span className="font-mono-num text-2xl font-semibold text-slate-900 leading-tight mt-0.5">
                        {Math.round(animatedDonutMain)}g
                      </span>
                      <span className="text-[10px] text-slate-500 mt-0.5">
                        Ketuk segmen
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Interactive Macro Legend Breakdown */}
            <div className="md:col-span-7 space-y-2.5">
              {macroSummary.segments.map((seg) => {
                const isSelected = activeMacro === seg.key;
                return (
                  <button
                    key={seg.key}
                    type="button"
                    onClick={() =>
                      setActiveMacro((curr) => (curr === seg.key ? null : seg.key))
                    }
                    className={`w-full min-h-[58px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ios-transition active:scale-[0.98] ${
                      isSelected
                        ? 'bg-white/90 border-slate-900/25 shadow-md'
                        : 'bg-white/55 border-white/85 hover:bg-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded-full shrink-0 ${seg.dotClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-semibold text-slate-800">
                            {seg.label}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {seg.targetPct}
                          </span>
                        </div>
                        <div className="font-mono-num text-xs text-slate-500 mt-0.5">
                          Total {seg.grams.toFixed(0)}g · Rata-rata {seg.avgGrams.toFixed(0)}g/hari
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={`font-mono-num text-lg font-semibold ${seg.textClass}`}>
                        {Math.round(seg.pct)}%
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {Math.round(seg.kcal).toLocaleString('id-ID')} kkal
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
