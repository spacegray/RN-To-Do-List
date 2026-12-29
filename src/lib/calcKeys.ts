import type { CalcAction, CalcState, Op } from './calc.ts';

/* The calculator's keys, for its page and its pop-out window. Pure: runs under `node --test`. */

export type Key = { label: string; action: CalcAction; kind?: 'op' | 'eq' | 'fn'; a11y?: string };

export const keys: Key[] = [
  { label: 'AC', action: { type: 'clear' }, kind: 'fn', a11y: 'All clear' },
  { label: '±', action: { type: 'negate' }, kind: 'fn', a11y: 'Plus minus' },
  { label: '%', action: { type: 'percent' }, kind: 'fn', a11y: 'Percent' },
  { label: '÷', action: { type: 'op', op: '÷' }, kind: 'op', a11y: 'Divide' },
  ...['7', '8', '9'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '×', action: { type: 'op', op: '×' }, kind: 'op', a11y: 'Multiply' },
  ...['4', '5', '6'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '−', action: { type: 'op', op: '−' }, kind: 'op', a11y: 'Minus' },
  ...['1', '2', '3'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '+', action: { type: 'op', op: '+' }, kind: 'op', a11y: 'Plus' },
  { label: '0', action: { type: 'digit', digit: '0' } },
  { label: '.', action: { type: 'decimal' }, a11y: 'Decimal point' },
  { label: '⌫', action: { type: 'backspace' }, a11y: 'Delete' },
  { label: '=', action: { type: 'equals' }, kind: 'eq', a11y: 'Equals' },
];

const keyMap: Record<string, CalcAction> = {
  '+': { type: 'op', op: '+' }, '-': { type: 'op', op: '−' }, '*': { type: 'op', op: '×' }, x: { type: 'op', op: '×' }, '/': { type: 'op', op: '÷' },
  Enter: { type: 'equals' }, '=': { type: 'equals' }, '.': { type: 'decimal' }, ',': { type: 'decimal' }, '%': { type: 'percent' },
  Backspace: { type: 'backspace' }, Escape: { type: 'clear' }, Delete: { type: 'clear' },
};

type Pressed = { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean };
/** What a key on the keyboard does, if anything. */
export function keyAction(e: Pressed): CalcAction | null {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') return { type: 'undo' };
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  if (/^\d$/.test(e.key)) return { type: 'digit', digit: e.key };
  return Object.hasOwn(keyMap, e.key) ? keyMap[e.key] : null;
}

/** An operator that was just pressed stays lit until the next number. */
export const isLit = (k: Key, s: Pick<CalcState, 'tokens' | 'entry'>): boolean =>
  k.kind === 'op' && s.entry === '' && s.tokens.length > 0 && s.tokens[s.tokens.length - 1].value === (k.action as { op: Op }).op;
