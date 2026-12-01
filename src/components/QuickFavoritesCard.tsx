import { useMemo, useState } from 'react';
import { Check, Plus, Sparkles, Star } from 'lucide-react';
import { MEAL_TIMES } from '../data/foods';
import type { FoodItem, MealTime } from '../types';

interface QuickFavoritesCardProps {
  favoriteFoodIds: string[];
  allFoods: FoodItem[];
  defaultMealTime: MealTime;
  onQuickAddFood: (food: FoodItem, mealTime: MealTime) => void;
  onManageFavorites: () => void;
}

export function QuickFavoritesCard({
  favoriteFoodIds,
  allFoods,
  defaultMealTime,
  onQuickAddFood,
  onManageFavorites,
}: QuickFavoritesCardProps) {
  const [mealTime, setMealTime] = useState<MealTime>(defaultMealTime);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const favoriteFoods = useMemo(() => {
    const foodMap = new Map(allFoods.map((f) => [f.id, f]));
    const resolved: FoodItem[] = [];
    for (const id of favoriteFoodIds) {
      const found = foodMap.get(id);
      if (found) resolved.push(found);
    }
    return resolved.slice(0, 8);
  }, [favoriteFoodIds, allFoods]);

  const handleTapFood = (food: FoodItem) => {
    onQuickAddFood(food, mealTime);
    setJustAddedId(food.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === food.id ? null : curr));
    }, 850);
  };

  return (
    <section
      aria-label="Quick-Log Makanan Favorit 1x Tap"
      className="ios-glass rounded-[28px] p-5 text-slate-800 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-200/90 to-orange-200/80 border border-white/95 flex items-center justify-center shrink-0 shadow-xs">
            <Star className="w-4 h-4 text-amber-600 fill-amber-500" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 truncate">
              Quick-Log Favorit (1x Tap)
            </h2>
            <p className="text-[11px] text-slate-500 truncate">
              Ketuk menu favorit untuk langsung masuk jurnal hari ini
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onManageFavorites}
          className="min-h-[38px] px-3 rounded-xl bg-white/75 hover:bg-white border border-white/95 text-xs font-semibold text-slate-700 hover:text-slate-900 self-start sm:self-auto shrink-0 active:scale-95 transition-all"
        >
          Atur Favorit
        </button>
      </div>

      {/* Compact Meal Time Selector */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900/6 border border-white/80">
        {MEAL_TIMES.map((m) => {
          const active = mealTime === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMealTime(m.id)}
              className={`min-h-[36px] px-2 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all ios-transition active:scale-95 ${
                active
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.id === 'siang' ? 'Siang' : m.id === 'malam' ? 'Malam' : m.label}
            </button>
          );
        })}
      </div>

      {favoriteFoods.length === 0 ? (
        <div className="rounded-2xl bg-white/60 border border-white/90 p-4 text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Belum ada menu favorit tersimpan
          </div>
          <p className="text-[11px] text-slate-500">
            Ketuk ikon bintang pada menu di tab Katalog untuk menyimpannya di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {favoriteFoods.map((food) => {
            const added = justAddedId === food.id;
            return (
              <button
                key={food.id}
                type="button"
                onClick={() => handleTapFood(food)}
                aria-label={`Tambah cepat ${food.name} ${food.calories} kkal`}
                className={`min-h-[68px] p-3 rounded-2xl text-left border transition-all ios-transition active:scale-95 flex flex-col justify-between gap-1.5 ${
                  added
                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                    : 'bg-white/75 hover:bg-white border-white/95 text-slate-800 shadow-xs'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-xs font-semibold leading-snug line-clamp-2">
                    {food.name}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                      added
                        ? 'bg-white/25 text-white'
                        : 'bg-slate-900/6 text-slate-700'
                    }`}
                  >
                    {added ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      added ? 'text-white' : 'text-emerald-700'
                    }`}
                  >
                    +{food.calories} kkal
                  </span>
                  <span
                    className={`text-[10px] truncate max-w-[78px] ${
                      added ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {food.portion}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
