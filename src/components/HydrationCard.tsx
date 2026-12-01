import { Droplets, Minus, Plus } from 'lucide-react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface HydrationCardProps {
  glasses: number;
  goalGlasses?: number;
  onChangeGlasses: (nextGlasses: number) => void;
}

const ML_PER_GLASS = 250;
const MAX_GLASSES = 16;

export function HydrationCard({
  glasses,
  goalGlasses = 8,
  onChangeGlasses,
}: HydrationCardProps) {
  const safeGlasses = Math.max(0, Math.min(glasses, MAX_GLASSES));
  const totalMl = safeGlasses * ML_PER_GLASS;
  const goalMl = goalGlasses * ML_PER_GLASS;
  const fillPct = Math.min((safeGlasses / goalGlasses) * 100, 100);
  const reachedGoal = safeGlasses >= goalGlasses;

  const animatedMl = useAnimatedNumber(totalMl, 340);

  // Translate liquid smoothly inside the glass interior (y=12 to y=88, height=76)
  const liquidTopY = 88 - (fillPct / 100) * 74;

  return (
    <section
      aria-label="Hidrasi Harian"
      className="ios-glass rounded-[28px] p-5 sm:p-6 text-slate-800"
    >
      <div className="flex items-center justify-between gap-4">
        {/* Left: iOS Animated Glass Cup Visual */}
        <div className="relative w-[76px] h-[94px] shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 80 100"
            className="w-full h-full overflow-visible drop-shadow-[0_8px_14px_rgba(14,165,233,0.16)]"
            role="img"
            aria-label={`Gelas air terisi ${Math.round(fillPct)} persen`}
          >
            <defs>
              {/* Tapered iOS Glass Silhouette Clip Path */}
              <clipPath id="ios-cup-clip">
                <path d="M 15 12 L 65 12 L 59 84 C 58.6 88 55.4 90 51.5 90 L 28.5 90 C 24.6 90 21.4 88 21 84 Z" />
              </clipPath>
              <linearGradient id="water-fill-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#0284C7" />
              </linearGradient>
              <linearGradient id="water-back-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient id="glass-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
                <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.35" />
              </linearGradient>
            </defs>

            {/* Glass Empty Interior Background */}
            <path
              d="M 15 12 L 65 12 L 59 84 C 58.6 88 55.4 90 51.5 90 L 28.5 90 C 24.6 90 21.4 88 21 84 Z"
              fill="rgba(255, 255, 255, 0.52)"
            />

            {/* Animated Rising Liquid & Dual Wave */}
            <g clipPath="url(#ios-cup-clip)">
              <g
                style={{
                  transform: `translate3d(0, ${liquidTopY}px, 0)`,
                  transition: 'transform 540ms cubic-bezier(0.32, 0.72, 0, 1)',
                }}
              >
                {/* Back Wave Layer */}
                <g className="water-wave-back">
                  <path
                    d="M 0 3 Q 20 -3, 40 3 T 80 3 T 120 3 T 160 3 L 160 95 L 0 95 Z"
                    fill="url(#water-back-grad)"
                  />
                </g>

                {/* Front Wave Layer */}
                <g className="water-wave-front">
                  <path
                    d="M 0 4 Q 20 10, 40 4 T 80 4 T 120 4 T 160 4 L 160 95 L 0 95 Z"
                    fill="url(#water-fill-grad)"
                  />
                </g>
              </g>
            </g>

            {/* Specular Vertical Highlight */}
            <path
              d="M 20 16 L 26 16 L 24 82 L 20 82 Z"
              fill="url(#glass-sheen)"
              clipPath="url(#ios-cup-clip)"
            />

            {/* Crisp Frosted Glass Rim & Outline */}
            <path
              d="M 15 12 L 65 12 L 59 84 C 58.6 88 55.4 90 51.5 90 L 28.5 90 C 24.6 90 21.4 88 21 84 Z"
              fill="none"
              stroke="rgba(255, 255, 255, 0.95)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <ellipse
              cx="40"
              cy="12"
              rx="25"
              ry="3.2"
              fill="rgba(255, 255, 255, 0.55)"
              stroke="rgba(255, 255, 255, 0.95)"
              strokeWidth="1.6"
            />
          </svg>
        </div>

        {/* Right: Info & 1-Tap Controls */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Droplets className="w-3.5 h-3.5 text-sky-600" />
                <span>Hidrasi Harian</span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-mono-num text-2xl font-semibold text-slate-900">
                  {safeGlasses}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / {goalGlasses} gelas
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="font-mono-num text-sm font-semibold text-sky-700">
                {Math.round(animatedMl).toLocaleString('id-ID')} ml
              </div>
              <div className="text-[11px] text-slate-500">
                {reachedGoal
                  ? 'Target tercapai'
                  : `Target ${goalMl.toLocaleString('id-ID')} ml`}
              </div>
            </div>
          </div>

          {/* 8 Interactive Glass Step Segments */}
          <div
            className="grid grid-cols-8 gap-1.5 mt-3"
            aria-label="Indikator jumlah gelas air"
          >
            {Array.from({ length: goalGlasses }).map((_, idx) => {
              const targetCount = idx + 1;
              const filled = safeGlasses >= targetCount;
              return (
                <button
                  key={targetCount}
                  type="button"
                  onClick={() =>
                    onChangeGlasses(
                      safeGlasses === targetCount ? targetCount - 1 : targetCount
                    )
                  }
                  aria-label={`Set ${targetCount} gelas air`}
                  className="py-2 flex items-center justify-center focus-visible:outline-none active:scale-90 transition-transform"
                >
                  <span
                    className={`h-2 w-full rounded-full transition-all duration-300 ios-transition ${
                      filled
                        ? 'bg-gradient-to-r from-sky-500 to-cyan-400 shadow-xs'
                        : 'bg-slate-900/10'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Tactile - / + 1 Gelas Controls */}
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={safeGlasses === 0}
              onClick={() => onChangeGlasses(Math.max(0, safeGlasses - 1))}
              aria-label="Kurangi 1 gelas air"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/75 hover:bg-white disabled:opacity-40 disabled:pointer-events-none border border-white/95 flex items-center justify-center text-slate-700 shadow-xs active:scale-95 transition-all ios-transition"
            >
              <Minus className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={safeGlasses >= MAX_GLASSES}
              onClick={() => onChangeGlasses(Math.min(MAX_GLASSES, safeGlasses + 1))}
              className="flex-1 min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 hover:brightness-105 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md shadow-sky-500/20 active:scale-95 transition-all ios-transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.4]" />
              <span>+1 Gelas (250 ml)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
