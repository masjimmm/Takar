import { useMemo, useState } from 'react';
import { Check, Plus, Search, Star, X } from 'lucide-react';
import { FOOD_CATEGORIES, INDONESIAN_FOODS, MEAL_TIMES } from '../data/foods';
import type { FoodCategory, FoodItem, MealTime } from '../types';

interface FoodCatalogViewProps {
  defaultMealTime: MealTime;
  customFoods: FoodItem[];
  favoriteFoodIds: string[];
  onToggleFavorite: (foodId: string) => void;
  onQuickAddFood: (food: FoodItem, mealTime: MealTime) => void;
}

type CategoryFilter = 'semua' | 'favorit' | FoodCategory;

export function FoodCatalogView({
  defaultMealTime,
  customFoods,
  favoriteFoodIds,
  onToggleFavorite,
  onQuickAddFood,
}: FoodCatalogViewProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('karbo');
  const [mealTime, setMealTime] = useState<MealTime>(defaultMealTime);
  const [query, setQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const favoriteSet = useMemo(() => new Set(favoriteFoodIds), [favoriteFoodIds]);

  const allFoods = useMemo(
    () => [...customFoods, ...INDONESIAN_FOODS],
    [customFoods]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allFoods.filter((item) => {
      if (q.length > 0) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.portion.toLowerCase().includes(q)
        );
      }
      if (activeCategory === 'semua') return true;
      if (activeCategory === 'favorit') return favoriteSet.has(item.id);
      return item.category === activeCategory;
    });
  }, [allFoods, activeCategory, query, favoriteSet]);

  const handleQuickAdd = (food: FoodItem) => {
    onQuickAddFood(food, mealTime);
    setJustAddedId(food.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === food.id ? null : curr));
    }, 900);
  };

  return (
    <section
      aria-label="Database Menu Indonesia"
      className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Database Nutrisi · {allFoods.length} Menu Indonesia
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-slate-800 mt-0.5">
            Katalog Menu &amp; Favorit 1-Tap
          </h2>
        </div>

        {/* Target Meal Time Quick Picker */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/6 border border-white/80 self-start sm:self-auto">
          {MEAL_TIMES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMealTime(m.id)}
              className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all active:scale-95 ${
                mealTime === m.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m.id === 'siang' ? 'Siang' : m.id === 'malam' ? 'Malam' : m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search + Category Tabs */}
      <div className="mt-4 space-y-3">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu Indonesia (mis. rendang, rawon, pempek, matcha)..."
            className="w-full h-11 pl-10 pr-10 rounded-2xl ios-glass-input text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveCategory('favorit');
            }}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 border flex items-center gap-1.5 transition-all active:scale-95 ${
              activeCategory === 'favorit' && !query
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : 'bg-white/65 border-white/90 text-slate-700 hover:text-slate-900'
            }`}
          >
            <Star
              className={`w-3.5 h-3.5 ${
                activeCategory === 'favorit' && !query
                  ? 'fill-white text-white'
                  : 'fill-amber-400 text-amber-500'
              }`}
            />
            Favorit ({favoriteFoodIds.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveCategory('semua');
            }}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-all active:scale-95 ${
              activeCategory === 'semua' && !query
                ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                : 'bg-white/65 border-white/90 text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua ({allFoods.length})
          </button>
          {FOOD_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setQuery('');
                setActiveCategory(cat.id);
              }}
              className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-all active:scale-95 ${
                activeCategory === cat.id && !query
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white/65 border-white/90 text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive Grid List */}
      {filtered.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {activeCategory === 'favorit'
              ? 'Belum ada menu yang ditandai favorit'
              : `Menu "${query}" tidak ditemukan`}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {activeCategory === 'favorit'
              ? 'Ketuk ikon bintang pada menu mana saja untuk menambahkannya ke Quick-Log Favorit.'
              : 'Coba kata kunci lain atau tambahkan lewat Menu Kustom di tombol +.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-slate-900/8 lg:divide-y-0 lg:grid lg:grid-cols-2 lg:gap-x-6">
          {filtered.map((food) => {
            const added = justAddedId === food.id;
            const isFav = favoriteSet.has(food.id);
            return (
              <div
                key={food.id}
                className="py-3 lg:border-b lg:border-slate-900/8 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-[15px] font-semibold text-slate-800 truncate">
                      {food.name}
                    </span>
                    {food.isCustom && (
                      <span className="text-[11px] font-medium text-sky-700 shrink-0">
                        · Kustom
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center flex-wrap gap-x-1.5">
                    <span>{food.portion}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      P {food.protein}g · K {food.carbs}g · L {food.fat}g
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right mr-1">
                    <span className="font-mono-num text-sm font-semibold text-slate-900">
                      {food.calories}
                    </span>
                    <span className="text-[11px] text-slate-500 ml-0.5">kkal</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(food.id)}
                    aria-label={
                      isFav
                        ? `Hapus ${food.name} dari favorit`
                        : `Simpan ${food.name} ke favorit`
                    }
                    className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center border transition-all active:scale-95 ${
                      isFav
                        ? 'bg-amber-50 border-amber-300/80 text-amber-500'
                        : 'bg-white/60 border-white/90 text-slate-400 hover:text-amber-500'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickAdd(food)}
                    aria-label={`Tambah ${food.name} ke jurnal`}
                    className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center border transition-all ios-transition active:scale-95 ${
                      added
                        ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                        : 'bg-white/75 text-slate-700 border-white/95 hover:bg-white shadow-sm'
                    }`}
                  >
                    {added ? (
                      <Check className="w-5 h-5 stroke-[2.5]" />
                    ) : (
                      <Plus className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
