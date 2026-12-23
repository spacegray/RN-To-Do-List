/**
 * Web: a drag that starts on a button still ends in a click there, so swiping the tab bar away would also press a tab.
 * Call `swiping(true)` when a swipe starts and `swiping(false)` when it ends; the click that follows is dropped.
 */
let until = 0;
export function swiping(on: boolean) {
  if (on) until = Infinity;
  else if (until === Infinity) until = Date.now() + 250; // a plain tap ends here too, and must still count
}

if (process.env.EXPO_OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (Date.now() < until) { e.stopPropagation(); e.preventDefault(); }
  }, true);
}
