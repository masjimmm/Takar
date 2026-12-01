import { BarChart3, Flame, Plus, SlidersHorizontal, Utensils } from 'lucide-react';
import type { AppTab } from '../types';

interface FloatingNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenFoodPicker: () => void;
}

export function FloatingNavBar({
  activeTab,
  onSelectTab,
  onOpenFoodPicker,
}: FloatingNavBarProps) {
  const navBtnClass = (tab: AppTab) =>
    `min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-all ios-transition active:scale-95 ${
      activeTab === tab
        ? 'bg-slate-900 text-white shadow-sm'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 pointer-events-none px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Navigasi Utama"
        className="pointer-events-auto mx-auto max-w-md h-[66px] px-2 rounded-full ios-glass-nav grid grid-cols-5 items-center gap-1"
      >
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          aria-current={activeTab === 'dashboard' ? 'page' : undefined}
          className={navBtnClass('dashboard')}
        >
          <Flame className="w-[20px] h-[20px]" />
          <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
            Hari Ini
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('history')}
          aria-current={activeTab === 'history' ? 'page' : undefined}
          className={navBtnClass('history')}
        >
          <BarChart3 className="w-[20px] h-[20px]" />
          <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
            Riwayat
          </span>
        </button>

        {/* Center Floating (+) Rakit Piringmu Button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenFoodPicker}
            aria-label="Rakit Piringmu — Tambah Makanan"
            className="w-[56px] h-[56px] -mt-5 rounded-full bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-500 text-white flex items-center justify-center shadow-[0_12px_26px_-4px_rgba(14,165,233,0.48),inset_0_2px_1px_rgba(255,255,255,0.55)] border-2 border-white/85 active:scale-90 hover:brightness-105 transition-all ios-transition"
          >
            <Plus className="w-7 h-7 stroke-[2.6]" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('catalog')}
          aria-current={activeTab === 'catalog' ? 'page' : undefined}
          className={navBtnClass('catalog')}
        >
          <Utensils className="w-[20px] h-[20px]" />
          <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
            Menu
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('target')}
          aria-current={activeTab === 'target' ? 'page' : undefined}
          className={navBtnClass('target')}
        >
          <SlidersHorizontal className="w-[20px] h-[20px]" />
          <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
            Target
          </span>
        </button>
      </nav>
    </div>
  );
}
