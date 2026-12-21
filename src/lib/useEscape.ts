import { useEffect, useLayoutEffect, useRef } from 'react';

/*
 * Escape closes the panel on top, and only that one (web).
 *
 * The listener runs in the capture phase: react-native-web's text fields stop key events from bubbling, so a normal
 * window listener never hears Escape while someone is typing. Stopping the event there also keeps it from reaching the
 * screen underneath (on the calculator, Escape means "clear").
 */
type Layer = { current: () => void };
const layers: Layer[] = [];

const onKeyDown = (e: KeyboardEvent) => {
  const top = layers[layers.length - 1];
  if (e.key !== 'Escape' || !top) return;
  e.preventDefault();
  e.stopPropagation();
  top.current();
};

/** True while a sheet, panel or tour is open, so screens underneath can ignore the keyboard. */
export const layerOpen = () => layers.length > 0;

export function useEscape(close: () => void, active = true) {
  const latest = useRef(close);
  useLayoutEffect(() => { latest.current = close; });
  useEffect(() => {
    if (!active || process.env.EXPO_OS !== 'web') return;
    const layer: Layer = { current: () => latest.current() };
    if (!layers.length) window.addEventListener('keydown', onKeyDown, true);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (!layers.length) window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [active]);
}
