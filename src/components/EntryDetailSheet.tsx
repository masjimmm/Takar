import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { MEAL_TIMES, PORTION_MULTIPLIERS } from '../data/foods';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { LogEntry, MealTime, PortionMultiplier } from '../types';

interface EntryDetailSheetProps {
  entry: LogEntry | null;
  onClose: () => void;
  onUpdateMultiplier: (entryId: string, multiplier: PortionMultiplier) => void;
  onUpdateMealTime: (entryId: string, mealTime: MealTime) => void;
  onDelete: (entryId: string) => void;
}

export function EntryDetailSheet({
  entry,
  onClose,
  onUpdateMultiplier,
  onUpdateMealTime,
  onDelete,
}: EntryDetailSheetProps) {
  const isOpen = entry !== null;
  const animatedKcal = useAnimatedNumber(entry?.calories ?? 0, 260);
  const animatedCarbs = useAnimatedNumber(entry?.carbs ?? 0, 260);
  const animatedProtein = useAnimatedNumber(entry?.protein ?? 0, 260);
  const animatedFat = useAnimatedNumber(entry?.fat ?? 0, 260);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 flex items-end justify-center transition-opacity duration-300 ios-transition ${
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Detail Nutrisi Makanan"
        style={{
          transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: 'transform 380ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className="relative w-full max-w-lg rounded-t-[32px] ios-glass-sheet px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-slate-800"
      >
        <div className="w-11 h-1.5 rounded-full bg-slate-300/90 mx-auto mb-4" />

        {entry && (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-800 truncate">
                  {entry.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Takaran dasar: {entry.portion}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail nutrisi"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/75 border border-white/95 flex items-center justify-center text-slate-700 shadow-sm active:scale-95 transition-transform"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nutrition Breakdown Grid */}
            <div className="grid grid-cols-4 gap-2.5 mt-5 py-4 border-y border-slate-900/8 text-center">
              <div>
                <div className="font-mono-num text-xl font-semibold text-slate-900">
                  {Math.round(animatedKcal)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">kkal</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-semibold text-sky-600">
                  {animatedCarbs.toFixed(1)}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Karbo</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-semibold text-emerald-600">
                  {animatedProtein.toFixed(1)}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Protein</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-semibold text-amber-600">
                  {animatedFat.toFixed(1)}g
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Lemak</div>
              </div>
            </div>

            {/* Portion Multiplier Control */}
            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-600 mb-2">
                Ubah Jumlah Porsi
              </p>
              <div className="grid grid-cols-4 gap-2">
                {PORTION_MULTIPLIERS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdateMultiplier(entry.id, m)}
                    className={`min-h-[44px] rounded-2xl font-mono-num text-sm font-semibold transition-all active:scale-95 border ${
                      entry.multiplier === m
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white/75 text-slate-700 border-white/95 hover:bg-white shadow-sm'
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>

            {/* Meal Time Switcher */}
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-600 mb-2">
                Waktu Makan
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {MEAL_TIMES.map((mt) => (
                  <button
                    key={mt.id}
                    type="button"
                    onClick={() => onUpdateMealTime(entry.id, mt.id)}
                    className={`min-h-[44px] px-2 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all active:scale-95 border ${
                      entry.mealTime === mt.id
                        ? 'bg-sky-500/15 border-sky-400/70 text-sky-900'
                        : 'bg-white/70 border-white/90 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mt.id === 'siang' ? 'Siang' : mt.id === 'malam' ? 'Malam' : mt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onDelete(entry.id);
                  onClose();
                }}
                className="min-h-[48px] px-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-sm font-semibold flex items-center justify-center gap-2 active:scale-95 transition-transform"
              >
                <Trash2 className="w-4 h-4" />
                Hapus
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] rounded-2xl bg-slate-900 text-white text-sm font-semibold shadow-md active:scale-[0.98] transition-transform"
              >
                Selesai
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
