import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcReducer, initialCalc, displayValue, liveTotal, pendingExpr, readNumber, tapeToText, type CalcAction, type CalcState } from '../src/lib/calc.ts';

const press = (keys: string, start: CalcState = initialCalc): CalcState =>
  [...keys.replace(/\s/g, '')].reduce<CalcState>((s, k) => {
    const map: Record<string, CalcAction> = {
      '+': { type: 'op', op: '+' }, '-': { type: 'op', op: '−' }, '*': { type: 'op', op: '×' }, '/': { type: 'op', op: '÷' },
      '=': { type: 'equals' }, '.': { type: 'decimal' }, '%': { type: 'percent' }, '~': { type: 'negate' },
      '<': { type: 'backspace' }, 'C': { type: 'clear' }, 'U': { type: 'undo' },
    };
    return calcReducer(s, map[k] ?? { type: 'digit', digit: k });
  }, start);

test('respects operator precedence', () => {
  assert.equal(displayValue(press('2+3*4=')), '14');
  assert.equal(displayValue(press('10-6/3=')), '8');
});

test('fixes floating point noise', () => {
  assert.equal(displayValue(press('.1+.2=')), '0.3');
  assert.equal(displayValue(press('1.1*3=')), '3.3');
});

test('groups thousands', () => {
  assert.equal(displayValue(press('1240*1000=')), '1,240,000');
});

test('divide by zero shows an error and recovers on the next digit', () => {
  const s = press('5/0=');
  assert.equal(displayValue(s), "Can't divide by zero");
  assert.equal(displayValue(press('7', s)), '7');
});

test('swaps a repeated operator instead of stacking it', () => {
  const s = press('8+*');
  assert.equal(pendingExpr(s), '8 ×');
  assert.equal(displayValue(press('2=', s)), '16');
});

test('percent of the left operand for + and −', () => {
  assert.equal(displayValue(press('200+10%=')), '220');
  assert.equal(displayValue(press('50%')), '0.5');
  assert.equal(displayValue(press('80*25%=')), '20');
});

test('negate and backspace', () => {
  assert.equal(displayValue(press('12~')), '-12');
  assert.equal(displayValue(press('123<')), '12');
  assert.equal(displayValue(press('7<')), '0');
  const s = press('12+');
  assert.equal(displayValue(press('<', s)), '12'); // operator removed, 12 editable again
  assert.equal(pendingExpr(press('<', s)), '');
});

test('chains from the previous result and records the tape', () => {
  const s = press('1250*.2=+1250=');
  assert.equal(displayValue(s), '1,500');
  assert.equal(tapeToText(s.tape), '1,250 × 0.2 = 250\n250 + 1,250 = 1,500');
});

test('a digit after equals starts a new calculation', () => {
  const s = press('2+2=5');
  assert.equal(displayValue(s), '5');
  assert.equal(pendingExpr(s), '');
});

test('undo steps back one key at a time', () => {
  const s = press('12+3');
  assert.equal(displayValue(press('U', s)), '12');
  assert.equal(pendingExpr(press('UU', s)), '');
  assert.equal(displayValue(press('UUU', s)), '1');
  assert.equal(press('UUUUUU', s).past.length, 0);
});

test('ignores a second decimal point and caps length', () => {
  assert.equal(displayValue(press('1.2.3')), '1.23');
  assert.equal(displayValue(press('9999999999999999999')).replace(/,/g, '').length, 15);
});

test('QA: keeps every digit typed, percent of the running total, backspace on 1e-14', () => {
  const run = (keys: CalcAction[]) => keys.reduce(calcReducer, initialCalc);
  const digits = (s: string): CalcAction[] => [...s].map((d) => (d === '.' ? { type: 'decimal' } : { type: 'digit', digit: d }) as CalcAction);
  assert.equal(run([...digits('1000000000000'), { type: 'op', op: '+' }, ...digits('1'), { type: 'equals' }]).entry, '1000000000001');
  assert.equal(run([...digits('2'), { type: 'op', op: '×' }, ...digits('3'), { type: 'op', op: '+' }, ...digits('10'), { type: 'percent' }, { type: 'equals' }]).entry, '6.6');
  assert.equal(run([...digits('0.1'), { type: 'op', op: '+' }, ...digits('0.2'), { type: 'equals' }]).entry, '0.3');
  const tiny = run([...digits('1'), { type: 'op', op: '÷' }, ...digits('1000000000000'), { type: 'equals' }, { type: 'percent' }, { type: 'backspace' }]);
  assert.equal(tiny.entry, '0');
});

test('a digit after % starts a new number instead of adding to the result', () => {
  assert.equal(displayValue(press('50%3')), '3');
  assert.equal(displayValue(press('200+10%5=')), '205');
  assert.equal(displayValue(press('50%.5')), '0.5');
  assert.equal(displayValue(press('50%~3')), '3');
  assert.equal(displayValue(press('200+10%=')), '220');
  // undo and other keys clear the flag, so typing carries on normally
  assert.equal(displayValue(press('50%U3')), '503');
  assert.equal(displayValue(press('50%<3')), '0.3');
});

test('a digit after flipping the sign of a result starts fresh', () => {
  assert.equal(displayValue(press('2+3=~')), '-5');
  assert.equal(displayValue(press('2+3=~4')), '4');
  assert.equal(displayValue(press('2+3=~+1=')), '-4');
});

test('thirds come back whole', () => {
  assert.equal(displayValue(press('1/3=*3=')), '1');
  assert.equal(displayValue(press('1000/3=*3=')), '1,000');
  assert.equal(displayValue(press('1/3=')), '0.333333333333333');
  assert.equal(displayValue(press('2/3=')), '0.666666666666667');
});

test('a loaded number acts like a result: operators continue from it, digits replace it, undo brings back the old one', () => {
  const s = calcReducer(press('8+'), { type: 'load', value: 92.5, line: { expr: '100 USD', result: '92.50 EUR' } });
  assert.equal(displayValue(s), '92.5');
  assert.equal(pendingExpr(s), '');
  assert.equal(tapeToText(s.tape), '100 USD = 92.50 EUR');
  assert.equal(displayValue(press('*2=', s)), '185');
  assert.equal(displayValue(press('7', s)), '7');
  assert.equal(pendingExpr(press('U', s)), '8 +');
});

test('the running total is known before pressing equals', () => {
  assert.equal(liveTotal(press('120*3')), 360);
  assert.equal(liveTotal(press('120*')), 120);
  assert.equal(liveTotal(press('12.')), 12);
  assert.equal(liveTotal(initialCalc), 0);
  assert.equal(liveTotal(press('5/0')), null);
  assert.equal(liveTotal(press('5/0=')), null);
});

test('an earlier answer takes the place of the number being typed, and the sum before it stays', () => {
  const use = (s: CalcState, value: number) => calcReducer(s, { type: 'use', value });
  const s = press('=', use(press('12+3'), 360));
  assert.equal(displayValue(s), '372');
  assert.equal(displayValue(press('=', use(press('12+'), 0.5))), '12.5');
  assert.equal(displayValue(use(press('2+2='), 9)), '9');
  assert.equal(displayValue(press('7', use(press('5'), 360))), '7'); // the next digit starts a new number
  assert.equal(displayValue(press('U', use(press('12+3'), 360))), '3');
  assert.equal(displayValue(use(press('5/0='), 4)), '4');
});

test('reads the number in an answer or in something pasted, and nothing else', () => {
  const good: [string, number][] = [['1,500', 1500], ['$1,250.00', 1250], [' 42\n', 42], ['-$3.50', -3.5], ['\u22127', -7], ['2,300.10 MXN', 2300.1], ['.5', 0.5], ['1.5e-10', 1.5e-10], ['12 €', 12]];
  for (const [text, n] of good) assert.equal(readNumber(text), n, text);
  for (const text of ['', '-', '$', 'hello', '1,50', '1.2.3', '12 34', '555-0100', 'e5', 'USD']) assert.equal(readNumber(text), null, text);
});
