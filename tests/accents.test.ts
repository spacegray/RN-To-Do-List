import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accentsFrom, contrast, readable, textOn } from '../src/theme/accents.ts';

const light = ['#FAF8F3', '#FFFFFF', '#F1EEE6', '#FFFDF6'];
const dark = ['#0E0D14', '#1A1824', '#24212F', '#15131D'];
const picks = [
  ['#7FD6FF', '#4E8CFF', '#4B2BFF'], ['#1B1440', '#3B2A9E', '#8A2BB8'], ['#FFF1A6', '#FFD24D', '#FF9F5A', '#FF6B8B'],
  ['#1F3B3A', '#3E6E68', '#A9C9C1', '#E8F0EE'], ['#000000', '#FFFFFF'], ['#808080', '#777777'], ['#D8F55B', '#D8F55B'],
];

test('text stays readable on every accent, whatever is picked', () => {
  for (const fill of picks) {
    for (const pages of [light, dark]) {
      const a = accentsFrom(fill, pages);
      for (const [bg, fg] of [[a.violet, a.onViolet], [a.coral, a.onCoral], [a.pink, a.onPink], [a.lime, a.onLime], [a.eq[0], a.onEq], [a.eq[1], a.onEq]]) {
        assert.ok(contrast(bg, fg) >= 4.5, `${fg} on ${bg} from ${fill}`);
      }
      for (const p of pages) assert.ok(contrast(a.violet, p) >= 4.5, `${a.violet} on ${p} from ${fill}`);
    }
  }
});

test('the picked colors are used as they are for buttons', () => {
  const a = accentsFrom(['#4B2BFF', '#7FD6FF', '#4E8CFF'], light);
  assert.deepEqual([a.pink, a.lime, a.coral], ['#7FD6FF', '#4E8CFF', '#4B2BFF']);
  assert.equal(readable('#111111', light), '#111111'); // already reads: left alone
  assert.equal(textOn('#FFF1A6'), '#111111');
  assert.equal(textOn('#1B1440'), '#FFFFFF');
});
