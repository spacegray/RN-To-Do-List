import test from 'node:test';
import assert from 'node:assert/strict';
import { cover } from '../src/lib/cover.ts';

test('a picture fills its box and keeps its shape', () => {
  for (const box of [{ w: 1280, h: 800 }, { w: 390, h: 374 }, { w: 910, h: 700 }, { w: 1920, h: 1080 }]) {
    const r = cover(box, { w: 2560, h: 1600 }, 0.3, 0.7);
    assert.ok(r.width >= box.w - 1e-6 && r.height >= box.h - 1e-6);
    assert.ok(Math.abs(r.width / r.height - 1.6) < 1e-9);
    assert.ok(r.left <= 1e-6 && r.top <= 1e-6 && r.left + r.width >= box.w - 1e-6 && r.top + r.height >= box.h - 1e-6);
  }
});

test('the chosen part stays in view', () => {
  assert.equal(cover({ w: 100, h: 100 }, { w: 200, h: 100 }, 1).left, -100);
  assert.ok(Math.abs(cover({ w: 100, h: 100 }, { w: 200, h: 100 }, 0).left) < 1e-9);
});
