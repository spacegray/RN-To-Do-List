import { useEffect, useState } from 'react';

type Area = { top: number; height: number };

const read = (): Area | null => {
  const v = typeof window === 'undefined' ? null : window.visualViewport;
  // pinch-zoomed: the visible part is a magnified corner, not the space above a keyboard
  if (!v || v.scale > 1.05) return null;
  return { top: Math.max(0, v.offsetTop), height: v.height };
};

/**
 * The part of the page that isn't under the on-screen keyboard (web). Phone browsers slide the keyboard over the page
 * without resizing it, so a full-height sheet has to fit itself to this. Null on iOS and Android apps, where
 * KeyboardAvoidingView does the same job.
 */
export function useVisibleArea(): Area | null {
  const web = process.env.EXPO_OS === 'web';
  const [area, setArea] = useState<Area | null>(() => (web ? read() : null));
  useEffect(() => {
    const v = web && typeof window !== 'undefined' ? window.visualViewport : null;
    if (!v) return;
    const update = () => setArea((old) => {
      const next = read();
      return old && next && old.top === next.top && old.height === next.height ? old : next;
    });
    v.addEventListener('resize', update);
    v.addEventListener('scroll', update);
    return () => { v.removeEventListener('resize', update); v.removeEventListener('scroll', update); };
  }, [web]);
  return area;
}
