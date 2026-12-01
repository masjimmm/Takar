import { useEffect, useRef, useState } from 'react';

export function useAnimatedNumber(target: number, duration = 420): number {
  const [display, setDisplay] = useState<number>(target);
  const previousRef = useRef<number>(target);

  useEffect(() => {
    const startVal = previousRef.current;
    const diff = target - startVal;

    if (Math.abs(diff) < 0.05) {
      setDisplay(target);
      previousRef.current = target;
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplay(target);
      previousRef.current = target;
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      // Smooth iOS ease-out curve
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + diff * eased;
      setDisplay(current);

      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
        previousRef.current = target;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      previousRef.current = target;
    };
  }, [target, duration]);

  return display;
}
