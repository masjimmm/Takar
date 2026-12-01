import { useRef, useState } from 'react';
import { Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import { MEAL_TIMES } from '../data/foods';
import type { LogEntry, MealTime } from '../types';

interface MealJournalListProps {
  entries: LogEntry[];
  onOpenAddForMeal: (mealTime: MealTime) => void;
  onDeleteEntry: (entryId: string) => void;
  onSelectEntry: (entry: LogEntry) => void;
}

interface SwipeableMealRowProps {
  entry: LogEntry;
  onDelete: (id: string) => void;
  onSelect: (entry: LogEntry) => void;
}

function SwipeableMealRow({ entry, onDelete, onSelect }: SwipeableMealRowProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    lockedAxisRef.current = null;
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;

    if (!lockedAxisRef.current) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        lockedAxisRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
    }

    if (lockedAxisRef.current === 'x') {
      const clamped = Math.max(-88, Math.min(0, dx));
      setOffsetX(clamped);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    startXRef.current = null;
    startYRef.current = null;
    if (offsetX < -44) {
      setOffsetX(-80);
    } else {
      setOffsetX(0);
    }
  };

  const handleRowClick = () => {
    if (offsetX < -10) {
      setOffsetX(0);
      return;
    }
    onSelect(entry);
  };

  return (
    <div className="relative overflow-hidden">
      {/* Swipe Delete Action */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-end pr-2"
        aria-hidden={offsetX === 0}
      >
        <button
          type="button"
          onClick={() => onDelete(entry.id)}
          className="h-11 px-4 rounded-2xl bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform"
        >
          <Trash2 className="w-4 h-4" />
          Hapus
        </button>
      </div>

      {/* Foreground Row */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 280ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className="relative flex items-center justify-between gap-2 py-3 px-1 bg-transparent"
      >
        <button
          type="button"
          onClick={handleRowClick}
          className="flex-1 min-w-0 text-left py-1 pr-2 active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 rounded-xl"
        >
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-[15px] font-semibold text-slate-800 truncate">
              {entry.name}
            </span>
            {entry.multiplier !== 1 && (
              <span className="font-mono-num text-xs font-semibold text-sky-700 shrink-0">
                {entry.multiplier}x
              </span>
            )}
          </div>
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
            <span className="truncate">{entry.portion}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              P {entry.protein.toFixed(1)}g / K {entry.carbs.toFixed(1)}g / L {entry.fat.toFixed(1)}g
            </span>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <div className="text-right mr-1">
            <span className="font-mono-num text-sm font-semibold text-slate-900">
              {Math.round(entry.calories)}
            </span>
            <span className="text-[11px] text-slate-500 ml-0.5">kkal</span>
          </div>
          <button
            type="button"
            onClick={() => onDelete(entry.id)}
            aria-label={`Hapus ${entry.name}`}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 active:scale-95 transition-all"
          >
            <Trash2 className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function MealJournalList({
  entries,
  onOpenAddForMeal,
  onDeleteEntry,
  onSelectEntry,
}: MealJournalListProps) {
  return (
    <section aria-label="Jurnal Makanan Hari Ini" className="space-y-4">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 className="text-lg font-semibold tracking-tight text-slate-800">
          Jurnal Hari Ini
        </h2>
        <span className="text-xs text-slate-500">
          Ketuk item untuk ubah porsi · Geser kiri untuk hapus
        </span>
      </div>

      {MEAL_TIMES.map((meal) => {
        const mealEntries = entries.filter((item) => item.mealTime === meal.id);
        const mealCalories = mealEntries.reduce((sum, item) => sum + item.calories, 0);

        return (
          <div key={meal.id} className="ios-glass rounded-[24px] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-[15px] font-semibold text-slate-800">
                    {meal.label}
                  </h3>
                  <span className="text-xs text-slate-500">{meal.hint}</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
                  {mealEntries.length > 0
                    ? `${mealEntries.length} item · ${Math.round(mealCalories)} kkal`
                    : 'Belum ada makanan'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onOpenAddForMeal(meal.id)}
                className="min-h-[44px] px-3.5 rounded-2xl bg-white/70 hover:bg-white/95 border border-white/90 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm active:scale-95 transition-all ios-transition"
              >
                <Plus className="w-4 h-4 text-emerald-600" />
                Tambah
              </button>
            </div>

            {mealEntries.length > 0 ? (
              <div className="mt-3 pt-1 border-t border-slate-900/8 divide-y divide-slate-900/8">
                {mealEntries.map((entry) => (
                  <SwipeableMealRow
                    key={entry.id}
                    entry={entry}
                    onDelete={onDeleteEntry}
                    onSelect={onSelectEntry}
                  />
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAddForMeal(meal.id)}
                className="mt-3 w-full min-h-[48px] rounded-2xl border border-dashed border-slate-300/90 bg-white/35 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-white/60 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                Ketuk untuk rakit piring {meal.label.toLowerCase()}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
