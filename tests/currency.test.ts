import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODES, RATES_URL, formatMoney, formatRate, formatRateDate, pairDate, parseRates, rateFor, roundMoney, searchCurrencies } from '../src/lib/currency.ts';

const row = (quote: string, rate: unknown, date = '2026-12-21') => ({ base: 'EUR', quote, rate, date });
// round numbers, to keep the sums easy to follow
const rates = parseRates([row('USD', 1.25), row('GBP', 0.8), row('JPY', 160, '2026-12-20')])!;

test('works out any pair from the euro rates', () => {
  assert.equal(rateFor(rates, 'EUR', 'USD'), 1.25);
  assert.equal(rateFor(rates, 'USD', 'EUR'), 0.8);
  assert.equal(rateFor(rates, 'USD', 'JPY'), 128);
  assert.equal(rateFor(rates, 'USD', 'USD'), 1);
  assert.equal(rateFor(rates, 'USD', 'CHF'), null);
  assert.equal(rateFor(null, 'USD', 'EUR'), null);
});

test('a pair is as old as its older rate', () => {
  assert.equal(pairDate(rates, 'USD', 'GBP'), '2026-12-21');
  assert.equal(pairDate(rates, 'USD', 'JPY'), '2026-12-20');
  assert.equal(pairDate(rates, 'EUR', 'GBP'), '2026-12-21');
});

test('drops rates that make no sense and refuses an answer with none left', () => {
  const r = parseRates([row('USD', 1.1), row('GBP', 0), row('CHF', -1), row('CAD', '1.5'), row('SEK', NaN), row('BTC', 0.00001), { ...row('PLN', 4), base: 'USD' }, row('NOK', 10, 'soon'), null]);
  assert.deepEqual(Object.keys(r!).sort(), ['EUR', 'USD']);
  assert.equal(parseRates([]), null);
  assert.equal(parseRates({ message: 'not found' }), null);
  assert.equal(parseRates(null), null);
});

test('money is rounded the way each currency is written', () => {
  assert.equal(formatMoney(1234.5, 'USD'), '1,234.50');
  assert.equal(formatMoney(1234.5, 'JPY'), '1,235');
  assert.equal(formatMoney(12.3456, 'KWD'), '12.346');
  assert.equal(formatMoney(1.005, 'USD'), '1.01');
  assert.equal(formatMoney(0, 'EUR'), '0.00');
  assert.equal(formatMoney(-20, 'EUR'), '-20.00');
  assert.equal(formatMoney(0.5, 'USD'), '0.50');
});

test('tiny amounts never read as zero, and huge ones stay readable', () => {
  assert.equal(formatMoney(0.0042917, 'USD'), '0.0043');
  assert.equal(formatMoney(0.4, 'JPY'), '0.4');
  assert.equal(formatMoney(1.2e21, 'USD'), '1.20e+21');
  assert.equal(roundMoney(0.0042917, 'USD'), 0.0043);
});

test('rate line keeps four meaningful digits', () => {
  assert.equal(formatRate(0.93397), '0.9340');
  assert.equal(formatRate(26058.654), '26,058.65');
  assert.equal(formatRate(1.0707), '1.0707');
  assert.equal(formatRate(0.0000384), '0.00003840');
});

test('the rate date stays on its day in every time zone', () => {
  assert.equal(formatRateDate('2026-12-21'), 'Dec 21');
});

test('search finds codes and names, with or without accents', () => {
  assert.deepEqual(searchCurrencies('yen'), ['JPY']);
  assert.deepEqual(searchCurrencies('zloty'), ['PLN']);
  assert.ok(searchCurrencies('dollar').includes('USD'));
  assert.deepEqual(searchCurrencies('gbp'), ['GBP']);
  assert.equal(searchCurrencies('  ').length, CODES.length);
  assert.deepEqual(searchCurrencies('nothing'), []);
});

test('the request asks for every currency on offer and sends nothing else', () => {
  const url = new URL(RATES_URL);
  assert.equal(url.host, 'api.frankfurter.dev');
  assert.equal(url.searchParams.get('quotes')!.split(',').length, CODES.length - 1);
  assert.deepEqual([...url.searchParams.keys()].sort(), ['base', 'quotes']);
});
