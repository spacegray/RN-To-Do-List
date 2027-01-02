import { useEffect, useState, type RefObject } from 'react';
import type { HostInstance } from 'react-native';

/**
 * How far to raise a bar at the bottom of the page so the on-screen keyboard doesn't cover it (web). Phone browsers slide the
 * keyboard over the page, and only promise to keep the field itself in view, not the buttons beside it.
 */
export function useKeyboardLift(bar: RefObject<HostInstance | null>, on: boolean): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const v = process.env.EXPO_OS === 'web' && typeof window !== 'undefined' ? window.visualViewport : null;
    if (!v || !on) return;
    const measure = () => setLift((now) => {
      const el = bar.current as unknown as HTMLElement | null;
      // a browser's own bars come and go by less than this; a keyboard takes far more. Pinch-zoomed pages are left alone
      if (!el || v.scale > 1.05 || document.documentElement.clientHeight - v.height < 120) return 0;
      return Math.max(0, Math.round(el.getBoundingClientRect().bottom + now - v.offsetTop - v.height));
    });
    const first = requestAnimationFrame(measure);
    v.addEventListener('resize', measure);
    v.addEventListener('scroll', measure);
    return () => { cancelAnimationFrame(first); v.removeEventListener('resize', measure); v.removeEventListener('scroll', measure); setLift(0); };
  }, [bar, on]);
  return lift;
}
