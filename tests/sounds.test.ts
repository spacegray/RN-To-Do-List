import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALERTS, ALERT_NAMES, EFFECTS, soundSummary, type Tone } from '../src/lib/soundNotes.ts';

const length = (t: Tone[]) => Math.max(...t.map((n) => n.at + n.dur));
/** the loudest it could get if every tone sounding at once lined up */
const loudest = (t: Tone[]) => Math.max(...t.map((n) => t.filter((m) => m.at <= n.at && m.at + m.dur > n.at).reduce((s, m) => s + m.peak, 0)));

test('effects are short and soft, and key taps are the quietest', () => {
  for (const [name, tones] of Object.entries(EFFECTS)) {
    assert.ok(length(tones) < 0.9, name);
    assert.ok(loudest(tones) <= 0.6, name);
  }
  assert.ok(length(EFFECTS.tap) < 0.06);
  assert.ok(Object.values(EFFECTS).every((t) => loudest(t) >= loudest(EFFECTS.tap)));
});

test('alerts are longer than effects but never loud enough to distort', () => {
  for (const [name, tones] of Object.entries(ALERTS)) {
    assert.ok(length(tones) > 1 && length(tones) < 3, name);
    assert.ok(loudest(tones) < 1, name);
  }
});

test('every tone can be played', () => {
  // the browser refuses slides and fades that reach zero
  for (const t of [...Object.values(EFFECTS), ...Object.values(ALERTS)].flat()) {
    assert.ok(t.f > 0 && (t.to ?? 1) > 0 && t.peak > 0 && t.dur > 0 && t.at >= 0);
  }
});

test('every alert has a name, plus Off', () => {
  assert.deepEqual(ALERT_NAMES.map((a) => a.key).sort(), [...Object.keys(ALERTS), 'off'].sort());
});

test('the settings row sums up both choices', () => {
  assert.equal(soundSummary(true, 'bell'), 'Bell');
  assert.equal(soundSummary(false, 'bell'), 'Bell only');
  assert.equal(soundSummary(true, 'off'), 'Effects only');
  assert.equal(soundSummary(false, 'off'), 'Off');
});
