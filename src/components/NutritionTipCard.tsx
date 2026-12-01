import { useState } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import { pickRandomTip } from '../data/tips';
import type { NutritionTip } from '../types';

export function NutritionTipCard() {
  const [tip, setTip] = useState<NutritionTip>(() => pickRandomTip());
  const [spinning, setSpinning] = useState(false);

  const handleNextTip = () => {
    setSpinning(true);
    setTip((current) => pickRandomTip(current.id));
    window.setTimeout(() => setSpinning(false), 320);
  };

  return (
    <section
      aria-label="Tips Nutrisi Hari Ini"
      className="ios-glass rounded-[26px] p-4 sm:p-5 text-slate-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-200/80 to-emerald-200/80 border border-white/85 flex items-center justify-center text-slate-800 shrink-0 shadow-sm">
            <Lightbulb className="w-5 h-5 text-amber-700" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-x-2 text-xs font-medium text-slate-500">
              <span>Tips Nutrisi Hari Ini</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold text-emerald-700">
                {tip.highlight}
              </span>
            </div>
            <h3 className="text-[15px] font-semibold tracking-tight text-slate-800 mt-0.5 leading-snug">
              {tip.title}
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-1">
              {tip.body}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleNextTip}
          aria-label="Ganti tips nutrisi lainnya"
          className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/60 hover:bg-white/85 border border-white/85 flex items-center justify-center text-slate-600 hover:text-slate-900 shrink-0 active:scale-95 transition-all ios-transition"
        >
          <RefreshCw
            className={`w-4 h-4 transition-transform duration-300 ${
              spinning ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>
    </section>
  );
}
