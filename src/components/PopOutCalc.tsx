import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../theme/useTheme';
import { useLook } from '../theme/look';
import { font, radius, stroke } from '../theme/tokens';
import { displayValue, exprString, formatNumber, liveTotal, normalize, readNumber } from '../lib/calc';
import { isLit, keyAction, keys } from '../lib/calcKeys';
import { press, useCalc } from '../store/calc';
import { useRates } from '../store/rates';
import { useUI } from '../store/ui';
import { closePopOut, copyFonts, nameWindow } from '../store/popOut';

/* The calculator in its pop-out window: the same sum and tape as the page. Plain elements with their own styles, as in PopOutPage. */
export function PopOutCalc({ win }: { win: Window }) {
  const c = useTheme();
  const look = useLook((s) => s.look);
  const state = useCalc();
  const [said, setSaid] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((text: string) => { setSaid(text); clearTimeout(timer.current); timer.current = setTimeout(() => setSaid(''), 2500); }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { copyFonts(win.document); }, [win, look]);
  useEffect(() => { nameWindow(win, 'Calculator'); }, [win]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Enter on a button reached with Tab presses that button
      if (e.key === 'Enter' && (e.target as HTMLElement | null)?.closest?.('button')) return;
      const a = keyAction(e);
      if (a) { e.preventDefault(); press(a); }
    };
    const onPaste = (e: ClipboardEvent) => {
      const n = readNumber(e.clipboardData?.getData('text') ?? '');
      e.preventDefault();
      if (n === null) say("That isn't a number"); else press({ type: 'use', value: n });
    };
    win.addEventListener('keydown', onKey);
    win.addEventListener('paste', onPaste);
    return () => { win.removeEventListener('keydown', onKey); win.removeEventListener('paste', onPaste); };
  }, [win, say]);

  const value = displayValue(state);
  const total = liveTotal(state);
  const typing = state.tokens.length > 0 && state.entry !== '';
  const expr = `${exprString(state.tokens)}${typing ? ` ${formatNumber(state.entry)}` : ''}`;
  const last = state.tape.at(-1);
  // the clipboard belongs to the window that's in use, which is this one
  const copy = () => {
    if (state.error) return say('Nothing to copy yet');
    win.navigator.clipboard.writeText(value.replace(/,/g, '')).then(() => say(`Copied ${value}`), () => say("Couldn't copy"));
  };
  const back = () => { useUI.getState().setTab('calc'); useRates.getState().setMode('calc'); closePopOut(); window.focus(); };

  return (
    // pressing a key with the mouse doesn't focus it, so Enter still means "="
    <div className="calc" onMouseDown={(e) => e.preventDefault()} style={{ background: c.bg, color: c.ink, colorScheme: c.mode }}>
      <style>{css(c)}</style>
      <div className="top">
        <button type="button" className="small" onClick={() => press({ type: 'undo' })} disabled={!state.past.length}>Undo</button>
        <button type="button" className="small" onClick={copy}>Copy</button>
        <button type="button" className="small end" onClick={back}>Open in app</button>
      </div>
      <div className="display">
        <div className="line" aria-live="polite">{said || (last ? `${last.expr} = ${last.result}` : '\u00a0')}</div>
        <div className="expr">{expr || '\u00a0'}{typing && total !== null ? <b>= {formatNumber(normalize(total))}</b> : null}</div>
        <div className="value" role="status" aria-label={`Display ${value}`} style={{ fontSize: value.length > 15 ? 22 : value.length > 11 ? 28 : value.length > 8 ? 34 : 42, color: state.error ? c.danger : undefined }}>{value}</div>
      </div>
      <div className="keys">
        {keys.map((k) => (
          <button key={k.label} type="button" className={`key ${isLit(k, state) ? 'lit' : k.kind ?? ''}`} aria-label={k.a11y ?? k.label} aria-pressed={k.kind === 'op' ? isLit(k, state) : undefined}
            onClick={() => press(k.action)}>{k.label}</button>
        ))}
      </div>
    </div>
  );
}

const css = (c: ReturnType<typeof useTheme>) => `
html, body { margin: 0; height: 100%; }
.calc { position: fixed; inset: 0; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; padding: 10px; overflow: hidden; }
button { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
button:focus-visible { outline: 3px solid ${c.violet}; outline-offset: 1px; }
.top { flex: none; display: flex; gap: 6px; }
.small { height: 32px; padding: 0 11px; border: ${stroke}px solid ${c.edge}; border-radius: ${radius.pill}px; background: ${c.card}; font: 13px/18px ${font.bold}; }
.small:disabled { opacity: .4; cursor: default; }
.end { margin-left: auto; }
.display { flex: none; border: ${stroke}px solid ${c.edge}; border-radius: ${radius.md}px; background: ${c.card}; padding: 8px 12px; text-align: right; }
.line, .expr { font: 13px/18px ${font.mono}; color: ${c.muted}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.expr { font-family: ${font.monoBold}; color: ${c.violet}; }
.expr b { font-weight: normal; color: ${c.ink}; margin-left: 8px; }
.value { font-family: ${font.black}; line-height: 46px; height: 46px; letter-spacing: -1px; white-space: nowrap; overflow: hidden; user-select: text; }
.keys { flex: 1 1 0; min-height: 0; display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: 6px; }
.key { min-height: 0; border: ${stroke}px solid ${c.edge}; border-radius: ${radius.md}px; background: ${c.card}; font: 20px/24px ${font.bold}; }
.key:hover { filter: brightness(.95); }
.key:active { transform: scale(.94); }
.fn { background: ${c.cardAlt}; }
.op { background: ${c.soft}; color: ${c.onSoft}; }
.lit { background: ${c.lime}; color: ${c.onLime}; }
.eq { background: linear-gradient(135deg, ${c.eq.join(', ')}); color: ${c.onEq}; }
@media (prefers-reduced-motion: reduce) { .key:active { transform: none; } }
`;
