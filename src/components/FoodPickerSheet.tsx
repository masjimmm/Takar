import { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, PlusCircle, RotateCcw, Search, Star, X } from 'lucide-react';
import {
  FOOD_CATEGORIES,
  INDONESIAN_FOODS,
  MEAL_TIMES,
  PORTION_MULTIPLIERS,
} from '../data/foods';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type { FoodCategory, FoodItem, MealTime, PortionMultiplier } from '../types';

export interface StagedPlateItem {
  food: FoodItem;
  multiplier: PortionMultiplier;
}

interface FoodPickerSheetProps {
  isOpen: boolean;
  initialMealTime: MealTime;
  customFoods: FoodItem[];
  favoriteFoodIds: string[];
  onToggleFavorite: (foodId: string) => void;
  onAddCustomFood: (food: FoodItem) => void;
  onClose: () => void;
  onSavePlate: (items: StagedPlateItem[], mealTime: MealTime) => void;
}

type CategoryFilter = 'semua' | 'favorit' | FoodCategory;

export function FoodPickerSheet({
  isOpen,
  initialMealTime,
  customFoods,
  favoriteFoodIds,
  onToggleFavorite,
  onAddCustomFood,
  onClose,
  onSavePlate,
}: FoodPickerSheetProps) {
  const [mealTime, setMealTime] = useState<MealTime>(initialMealTime);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('karbo');
  const [searchQuery, setSearchQuery] = useState('');
  const [stagedMap, setStagedMap] = useState<Record<string, StagedPlateItem>>({});

  // Custom food form state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<FoodCategory>('lauk');
  const [customPortion, setCustomPortion] = useState('1 porsi');
  const [customCalories, setCustomCalories] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMealTime(initialMealTime);
      setSearchQuery('');
      setShowCustomForm(false);
      setCustomError(null);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, initialMealTime]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const favoriteSet = useMemo(() => new Set(favoriteFoodIds), [favoriteFoodIds]);

  const allFoods = useMemo(
    () => [...customFoods, ...INDONESIAN_FOODS],
    [customFoods]
  );

  const filteredFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFoods.filter((food) => {
      if (q.length > 0) {
        return (
          food.name.toLowerCase().includes(q) ||
          food.portion.toLowerCase().includes(q)
        );
      }
      if (activeCategory === 'semua') return true;
      if (activeCategory === 'favorit') return favoriteSet.has(food.id);
      return food.category === activeCategory;
    });
  }, [allFoods, activeCategory, searchQuery, favoriteSet]);

  const stagedItems = useMemo(() => Object.values(stagedMap), [stagedMap]);

  const stagedSummary = useMemo(() => {
    return stagedItems.reduce(
      (acc, { food, multiplier }) => ({
        calories: acc.calories + food.calories * multiplier,
        protein: acc.protein + food.protein * multiplier,
        carbs: acc.carbs + food.carbs * multiplier,
        fat: acc.fat + food.fat * multiplier,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [stagedItems]);

  const animatedTotalKcal = useAnimatedNumber(stagedSummary.calories, 280);

  const handleToggleFood = (food: FoodItem) => {
    setStagedMap((prev) => {
      if (prev[food.id]) {
        const next = { ...prev };
        delete next[food.id];
        return next;
      }
      return {
        ...prev,
        [food.id]: { food, multiplier: 1 },
      };
    });
  };

  const handleSetMultiplier = (foodId: string, multiplier: PortionMultiplier) => {
    setStagedMap((prev) => {
      const existing = prev[foodId];
      if (!existing) return prev;
      return {
        ...prev,
        [foodId]: { ...existing, multiplier },
      };
    });
  };

  const handleCreateCustomFood = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const cal = Number(customCalories);

    if (name.length < 2) {
      setCustomError('Masukkan nama menu minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(cal) || cal < 0 || cal > 5000) {
      setCustomError('Masukkan angka kalori yang valid (0 – 5000 kkal).');
      return;
    }

    const protein = Math.max(0, Number(customProtein) || 0);
    const carbs = Math.max(0, Number(customCarbs) || 0);
    const fat = Math.max(0, Number(customFat) || 0);

    const newFood: FoodItem = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      category: customCategory,
      portion: customPortion.trim() || '1 porsi',
      calories: Math.round(cal),
      protein: Number(protein.toFixed(1)),
      carbs: Number(carbs.toFixed(1)),
      fat: Number(fat.toFixed(1)),
      isCustom: true,
    };

    onAddCustomFood(newFood);
    setStagedMap((prev) => ({
      ...prev,
      [newFood.id]: { food: newFood, multiplier: 1 },
    }));

    // Reset form & switch to its category
    setCustomName('');
    setCustomPortion('1 porsi');
    setCustomCalories('');
    setCustomProtein('');
    setCustomCarbs('');
    setCustomFat('');
    setCustomError(null);
    setActiveCategory(customCategory);
    setShowCustomForm(false);
  };

  const handleSave = () => {
    if (stagedItems.length === 0) return;
    onSavePlate(stagedItems, mealTime);
    setStagedMap({});
    onClose();
  };

  const handleResetTray = () => {
    setStagedMap({});
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 flex items-end justify-center transition-opacity duration-300 ios-transition ${
        isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Soft Light Dimmed Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm"
      />

      {/* Light iOS Bottom Sheet Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Rakit Piringmu"
        style={{
          transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: 'transform 420ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-[32px] ios-glass-sheet overflow-hidden text-slate-800"
      >
        {/* Drag Handle */}
        <div className="pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-11 h-1.5 rounded-full bg-slate-300/90" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-slate-800">
              Rakit Piringmu
            </h2>
            <p className="text-xs text-slate-500">
              Pilih beberapa menu sekaligus, atur porsi, lalu simpan
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowCustomForm((v) => !v);
                setCustomError(null);
              }}
              className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap active:scale-95 transition-all ios-transition ${
                showCustomForm
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white/75 text-slate-800 border-white/90 hover:bg-white shadow-sm'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              Menu Kustom
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup laci makanan"
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/75 hover:bg-white border border-white/90 flex items-center justify-center text-slate-700 shadow-sm active:scale-95 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Meal Time Segmented Control */}
        <div className="px-5 pb-3 shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900/6 border border-white/80">
            {MEAL_TIMES.map((m) => {
              const active = mealTime === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMealTime(m.id)}
                  className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ios-transition active:scale-95 ${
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
        </div>

        {/* Inline Custom Food Creator Panel */}
        {showCustomForm ? (
          <form
            onSubmit={handleCreateCustomFood}
            className="flex-1 overflow-y-auto px-5 pb-6 space-y-4"
          >
            <div className="rounded-2xl bg-white/70 border border-white/90 p-4 space-y-3.5 shadow-sm">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Tambah Menu Kustom
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menu akan tersimpan ke daftar lokalmu dan langsung masuk piring.
                </p>
              </div>

              <div>
                <label
                  htmlFor="custom-food-name"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nama Makanan / Minuman
                </label>
                <input
                  id="custom-food-name"
                  type="text"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  placeholder="Mis. Sate Taichan 5 Tusuk"
                  className="w-full h-11 px-3.5 rounded-xl ios-glass-input text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="custom-food-category"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kategori
                  </label>
                  <select
                    id="custom-food-category"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as FoodCategory)}
                    className="w-full h-11 px-3 rounded-xl ios-glass-input text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  >
                    {FOOD_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="custom-food-portion"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Takaran Porsi
                  </label>
                  <input
                    id="custom-food-portion"
                    type="text"
                    value={customPortion}
                    onChange={(e) => setCustomPortion(e.target.value)}
                    placeholder="1 porsi / 100g"
                    className="w-full h-11 px-3.5 rounded-xl ios-glass-input text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label
                    htmlFor="custom-food-cal"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Kalori (kkal) *
                  </label>
                  <input
                    id="custom-food-cal"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="5000"
                    value={customCalories}
                    onChange={(e) => {
                      setCustomCalories(e.target.value);
                      if (customError) setCustomError(null);
                    }}
                    placeholder="250"
                    className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-food-pro"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Protein (g)
                  </label>
                  <input
                    id="custom-food-pro"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={customProtein}
                    onChange={(e) => setCustomProtein(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-food-carb"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Karbo (g)
                  </label>
                  <input
                    id="custom-food-carb"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={customCarbs}
                    onChange={(e) => setCustomCarbs(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-food-fat"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Lemak (g)
                  </label>
                  <input
                    id="custom-food-fat"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.1"
                    value={customFat}
                    onChange={(e) => setCustomFat(e.target.value)}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl ios-glass-input font-mono-num text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                  />
                </div>
              </div>

              {customError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
                >
                  {customError}
                </p>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-200/75 text-slate-700 text-xs font-semibold active:scale-95 transition-transform"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-sm active:scale-[0.98] transition-transform"
                >
                  Tambahkan ke Piring
                </button>
              </div>
            </div>
          </form>
        ) : (
          <>
            {/* Instant Search Bar */}
            <div className="px-5 pb-3 shrink-0">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nasi, ayam, tempe, sayur asem, kopi..."
                  className="w-full h-11 pl-10 pr-10 rounded-2xl ios-glass-input text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/70"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Bersihkan pencarian"
                    className="absolute right-1 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Category Tabs + Favorit */}
            <div className="px-5 pb-3 shrink-0">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('favorit');
                  }}
                  className={`min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all ios-transition active:scale-95 border ${
                    activeCategory === 'favorit' && !searchQuery
                      ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                      : 'bg-white/65 border-white/90 text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      activeCategory === 'favorit' && !searchQuery
                        ? 'fill-white text-white'
                        : 'fill-amber-400 text-amber-500'
                    }`}
                  />
                  Favorit ({favoriteFoodIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('semua');
                  }}
                  className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ios-transition active:scale-95 border ${
                    activeCategory === 'semua' && !searchQuery
                      ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                      : 'bg-white/65 border-white/90 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua ({allFoods.length})
                </button>
                {FOOD_CATEGORIES.map((cat) => {
                  const active = activeCategory === cat.id && !searchQuery;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveCategory(cat.id);
                      }}
                      className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ios-transition active:scale-95 border ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                          : 'bg-white/65 border-white/90 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Food List */}
            <div className="flex-1 overflow-y-auto px-5 pb-6 divide-y divide-slate-900/8">
              {filteredFoods.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-700">
                    Menu "{searchQuery}" belum ada di daftar
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomName(searchQuery.trim());
                      setShowCustomForm(true);
                    }}
                    className="min-h-[44px] px-4 rounded-2xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Buat "{searchQuery.trim()}" sebagai Menu Kustom
                  </button>
                </div>
              ) : (
                filteredFoods.map((food) => {
                  const staged = stagedMap[food.id];
                  const isSelected = Boolean(staged);
                  const mult = staged?.multiplier ?? 1;
                  const effectiveKcal = Math.round(food.calories * mult);

                  return (
                    <div
                      key={food.id}
                      className={`py-3 transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/85 -mx-3 px-3 rounded-2xl my-1 border border-emerald-300/75 shadow-sm'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleToggleFood(food)}
                          className="flex-1 min-w-0 text-left py-1 active:scale-[0.98] transition-transform"
                        >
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
                              P {(food.protein * mult).toFixed(1)}g · K {(food.carbs * mult).toFixed(1)}g · L{' '}
                              {(food.fat * mult).toFixed(1)}g
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="text-right mr-1">
                            <div className="font-mono-num text-sm font-semibold text-slate-900">
                              {effectiveKcal}
                            </div>
                            <div className="text-[11px] text-slate-500">kkal</div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onToggleFavorite(food.id)}
                            aria-label={
                              favoriteSet.has(food.id)
                                ? `Hapus ${food.name} dari favorit`
                                : `Simpan ${food.name} ke favorit`
                            }
                            className={`min-w-[40px] min-h-[44px] rounded-2xl flex items-center justify-center border transition-all active:scale-95 ${
                              favoriteSet.has(food.id)
                                ? 'bg-amber-50 border-amber-300/80 text-amber-500'
                                : 'bg-white/65 border-white/90 text-slate-400 hover:text-amber-500'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                favoriteSet.has(food.id) ? 'fill-amber-400' : ''
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleFood(food)}
                            aria-label={isSelected ? `Batalkan ${food.name}` : `Tambah ${food.name}`}
                            className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center transition-all ios-transition active:scale-95 border ${
                              isSelected
                                ? 'bg-emerald-500 text-white border-emerald-600 shadow-md shadow-emerald-500/25'
                                : 'bg-white/80 text-slate-700 border-white/95 hover:bg-white shadow-sm'
                            }`}
                          >
                            {isSelected ? (
                              <Check className="w-5 h-5 stroke-[2.5]" />
                            ) : (
                              <Plus className="w-5 h-5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="mt-2.5 pt-2.5 border-t border-emerald-200/70 flex items-center justify-between gap-2">
                          <span className="text-xs text-emerald-800 font-semibold">
                            Jumlah porsi:
                          </span>
                          <div className="flex items-center gap-1.5">
                            {PORTION_MULTIPLIERS.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => handleSetMultiplier(food.id, p)}
                                className={`min-w-[44px] min-h-[38px] px-2.5 rounded-xl font-mono-num text-xs font-semibold transition-all active:scale-95 border ${
                                  mult === p
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white/80 text-slate-700 border-white hover:bg-white'
                                }`}
                              >
                                {p}x
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => handleToggleFood(food)}
                              aria-label={`Hapus ${food.name} dari piring`}
                              className="min-w-[38px] min-h-[38px] rounded-xl bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center active:scale-95 transition-transform"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Sticky Light Glass Plate Staging Footer */}
        <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-900/10 bg-white/80 backdrop-blur-xl shrink-0">
          {stagedItems.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800">
                    {stagedItems.length} item di piring
                  </span>
                  <span className="text-slate-300 mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono-num text-slate-600">
                    P {stagedSummary.protein.toFixed(0)}g · K {stagedSummary.carbs.toFixed(0)}g · L{' '}
                    {stagedSummary.fat.toFixed(0)}g
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetTray}
                  className="text-slate-500 hover:text-slate-800 flex items-center gap-1 py-1 px-2 rounded-lg active:scale-95 shrink-0 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>

              <button
                type="button"
                onClick={handleSave}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 active:scale-[0.97] transition-transform ios-transition"
              >
                <span>Simpan</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  +{Math.round(animatedTotalKcal).toLocaleString('id-ID')} kkal
                </span>
              </button>
            </div>
          ) : (
            <div className="h-12 rounded-2xl bg-slate-900/5 border border-slate-900/8 flex items-center justify-center text-xs font-medium text-slate-500">
              Ketuk tombol + pada makanan di atas untuk merakit piringmu
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
