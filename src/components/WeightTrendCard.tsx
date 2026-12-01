import { useMemo, useState } from 'react';
import { Plus, Scale, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { WeightEntry } from '../types';
import { formatIndonesianDate, getDateKey, getLastNDaysKeys } from '../utils/storage';

interface WeightTrendCardProps {
  entries: WeightEntry[];
  onSaveWeight: (dateKey: string, weightKg: number) => void;
  onDeleteWeight: (dateKey: string) => void;
}

export function WeightTrendCard({
  entries,
  onSaveWeight,
  onDeleteWeight,
}: WeightTrendCardProps) {
  const todayKey = useMemo(() => getDateKey(new Date()), []);
  const last30Keys = useMemo(() => getLastNDaysKeys(30), []);

  const [weightInput, setWeightInput] = useState('');
  const [dateInput, setDateInput] = useState(todayKey);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePointKey, setActivePointKey] = useState<string | null>(null);

  const last30Set = useMemo(() => new Set(last30Keys), [last30Keys]);

  const entries30 = useMemo(() => {
    return entries
      .filter((e) => last30Set.has(e.dateKey))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [entries, last30Set]);

  const latestEntry = entries30[entries30.length - 1] ?? entries[entries.length - 1] ?? null;
  const earliest30Entry = entries30.length >= 2 ? entries30[0] : null;
  const delta30 =
    latestEntry && earliest30Entry
      ? Number((latestEntry.weightKg - earliest30Entry.weightKg).toFixed(1))
      : null;

  const animatedLatest = useAnimatedNumber(latestEntry?.weightKg ?? 0, 320);

  const selectedPoint = useMemo(() => {
    if (entries30.length === 0) return null;
    return (
      entries30.find((e) => e.dateKey === activePointKey) ??
      entries30[entries30.length - 1]
    );
  }, [entries30, activePointKey]);

  // SVG chart math
  const chartGeometry = useMemo(() => {
    if (entries30.length === 0) return null;
    const width = 340;
    const height = 148;
    const padLeft = 36;
    const padRight = 14;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const weights = entries30.map((e) => e.weightKg);
    const rawMin = Math.min(...weights);
    const rawMax = Math.max(...weights);
    const padding = Math.max((rawMax - rawMin) * 0.25, 1.0);
    const minVal = Math.max(0, Number((rawMin - padding).toFixed(1)));
    const maxVal = Number((rawMax + padding).toFixed(1));
    const span = Math.max(maxVal - minVal, 0.5);

    const points = entries30.map((entry) => {
      const dayIdx = last30Keys.indexOf(entry.dateKey);
      const xRatio =
        entries30.length === 1
          ? 0.5
          : dayIdx >= 0
            ? dayIdx / Math.max(last30Keys.length - 1, 1)
            : 0;
      const x = padLeft + xRatio * plotW;
      const y = padTop + plotH - ((entry.weightKg - minVal) / span) * plotH;
      return {
        ...entry,
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
      };
    });

    const linePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
      .join(' ');

    const areaPath =
      points.length >= 2
        ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
        : '';

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotH,
      minVal,
      maxVal,
      midVal: Number(((minVal + maxVal) / 2).toFixed(1)),
      points,
      linePath,
      areaPath,
    };
  }, [entries30, last30Keys]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(weightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 250) {
      setErrorMsg('Masukkan berat badan antara 20 – 250 kg.');
      return;
    }

    const chosenDate = dateInput || todayKey;
    onSaveWeight(chosenDate, Number(parsed.toFixed(1)));
    setActivePointKey(chosenDate);
    setWeightInput('');
    setErrorMsg(null);
  };

  const recentList = useMemo(
    () => [...entries30].reverse().slice(0, 5),
    [entries30]
  );

  const firstDayLabel = formatIndonesianDate(last30Keys[0]).split(', ')[1] ?? last30Keys[0];

  return (
    <section
      aria-label="Tren Berat Badan 30 Hari"
      className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800 space-y-5"
    >
      {/* Header & KPI */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Progres 30 Hari Terakhir
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
            Tren Berat Badan
          </h2>
        </div>

        <div className="text-right">
          {latestEntry ? (
            <>
              <div className="flex items-baseline justify-end gap-1">
                <span className="font-mono-num text-2xl font-semibold text-slate-900">
                  {animatedLatest.toFixed(1)}
                </span>
                <span className="text-xs font-medium text-slate-500">kg</span>
              </div>
              {delta30 !== null && (
                <div
                  className={`inline-flex items-center gap-1 text-xs font-semibold mt-0.5 ${
                    delta30 < 0
                      ? 'text-emerald-700'
                      : delta30 > 0
                        ? 'text-amber-700'
                        : 'text-slate-500'
                  }`}
                >
                  {delta30 < 0 ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : delta30 > 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : null}
                  <span className="font-mono-num">
                    {delta30 > 0 ? `+${delta30}` : delta30} kg
                  </span>
                  <span className="font-normal text-slate-500">
                    {delta30 === 0 ? 'stabil' : '30 hari'}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="text-xs text-slate-500">Belum ada data</div>
          )}
        </div>
      </div>

      {/* Quick Periodic Weight Log Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-5 sm:col-span-5">
            <label htmlFor="weight-kg-input" className="sr-only">
              Berat badan (kg)
            </label>
            <div className="relative flex items-center">
              <Scale className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                id="weight-kg-input"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="20"
                max="250"
                value={weightInput}
                onChange={(e) => {
                  setWeightInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="65.0 kg"
                className="w-full h-11 pl-9 pr-3 rounded-2xl ios-glass-input font-mono-num text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
              />
            </div>
          </div>

          <div className="col-span-4 sm:col-span-4">
            <label htmlFor="weight-date-input" className="sr-only">
              Tanggal pencatatan
            </label>
            <input
              id="weight-date-input"
              type="date"
              max={todayKey}
              min={last30Keys[0]}
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full h-11 px-2.5 rounded-2xl ios-glass-input font-mono-num text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
            />
          </div>

          <div className="col-span-3 sm:col-span-3">
            <button
              type="submit"
              className="w-full h-11 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1 shadow-sm active:scale-95 transition-all ios-transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Catat
            </button>
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-600 bg-rose-50/85 border border-rose-200 rounded-xl px-3 py-1.5"
          >
            {errorMsg}
          </p>
        )}
      </form>

      {/* Simple Light Glass 30-Day Line Chart */}
      <div className="rounded-2xl bg-white/55 border border-white/85 p-3.5">
        {chartGeometry ? (
          <div>
            {/* Selected Point Readout */}
            {selectedPoint && (
              <div className="flex items-center justify-between text-xs mb-2 px-1">
                <span className="text-slate-500">
                  {formatIndonesianDate(selectedPoint.dateKey)}
                </span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {selectedPoint.weightKg.toFixed(1)} kg
                </span>
              </div>
            )}

            <svg
              viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
              className="w-full h-[156px] overflow-visible"
              role="img"
              aria-label="Grafik garis perubahan berat badan 30 hari terakhir"
            >
              <defs>
                <linearGradient id="weight-area-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="weight-line-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>

              {/* Subtle Horizontal Grid Lines + Y Labels */}
              {[
                { val: chartGeometry.maxVal, y: chartGeometry.padTop },
                {
                  val: chartGeometry.midVal,
                  y: chartGeometry.padTop + chartGeometry.plotH / 2,
                },
                {
                  val: chartGeometry.minVal,
                  y: chartGeometry.padTop + chartGeometry.plotH,
                },
              ].map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={chartGeometry.padLeft}
                    y1={tick.y}
                    x2={chartGeometry.width - chartGeometry.padRight}
                    y2={tick.y}
                    stroke="rgba(15, 23, 42, 0.08)"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chartGeometry.padLeft - 6}
                    y={tick.y + 3}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick.val.toFixed(1)}
                  </text>
                </g>
              ))}

              {/* Area Fill */}
              {chartGeometry.areaPath && (
                <path d={chartGeometry.areaPath} fill="url(#weight-area-grad)" />
              )}

              {/* Line Stroke */}
              {chartGeometry.points.length >= 2 && (
                <path
                  d={chartGeometry.linePath}
                  fill="none"
                  stroke="url(#weight-line-grad)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Interactive Data Point Nodes */}
              {chartGeometry.points.map((pt) => {
                const isSelected = selectedPoint?.dateKey === pt.dateKey;
                return (
                  <g
                    key={pt.dateKey}
                    onClick={() => setActivePointKey(pt.dateKey)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="14"
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 5.5 : 4}
                      fill={isSelected ? '#0F172A' : '#FFFFFF'}
                      stroke={isSelected ? '#FFFFFF' : '#0EA5E9'}
                      strokeWidth="2.4"
                    />
                  </g>
                );
              })}

              {/* X-Axis 30-Day Range Labels */}
              <text
                x={chartGeometry.padLeft}
                y={chartGeometry.height - 6}
                textAnchor="start"
                fill="#64748B"
                fontSize="9.5"
              >
                {firstDayLabel}
              </text>
              <text
                x={chartGeometry.width - chartGeometry.padRight}
                y={chartGeometry.height - 6}
                textAnchor="end"
                fill="#64748B"
                fontSize="9.5"
              >
                Hari Ini
              </text>
            </svg>
          </div>
        ) : (
          <div className="py-8 text-center">
            <p className="text-xs font-semibold text-slate-600">
              Belum ada catatan berat badan
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Catat berat badan pertamamu di atas untuk mulai melihat grafik tren 30 hari.
            </p>
          </div>
        )}
      </div>

      {/* Recent Weight Entries */}
      {recentList.length > 0 && (
        <div className="pt-1 border-t border-slate-900/8">
          <p className="text-xs font-semibold text-slate-600 mb-1.5">
            Catatan Terakhir ({entries30.length} entri)
          </p>
          <ul className="divide-y divide-slate-900/8">
            {recentList.map((entry) => (
              <li
                key={entry.dateKey}
                className="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setActivePointKey(entry.dateKey)}
                  className="flex-1 text-left flex items-center justify-between pr-2 min-h-[36px]"
                >
                  <span className="text-slate-600">
                    {formatIndonesianDate(entry.dateKey)}
                  </span>
                  <span className="font-mono-num text-sm font-semibold text-slate-900">
                    {entry.weightKg.toFixed(1)} kg
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteWeight(entry.dateKey)}
                  aria-label={`Hapus catatan berat ${entry.dateKey}`}
                  className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center active:scale-95 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
