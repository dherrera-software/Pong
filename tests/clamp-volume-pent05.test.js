const test = require('node:test');
const assert = require('node:assert/strict');

const { clampVolume } = require('../src/game/audio/settings.ts');

test('PENT-05 clampVolume(NaN) returns 0', () => {
  assert.equal(clampVolume(NaN), 0);
});

test('PENT-05 non-finite semantics preserved', () => {
  assert.equal(clampVolume(Infinity), 100);
  assert.equal(clampVolume(-Infinity), 0);
});

test('PENT-05 ordinary clamping and rounding unchanged', () => {
  assert.equal(clampVolume(0), 0);
  assert.equal(clampVolume(100), 100);
  assert.equal(clampVolume(50), 50);
  assert.equal(clampVolume(50.4), 50);
  assert.equal(clampVolume(50.5), 51);
  assert.equal(clampVolume(-1), 0);
  assert.equal(clampVolume(101), 100);
  assert.equal(clampVolume(-50.4), 0);
});

test('PENT-05 NaN result cannot serialize as JSON null', () => {
  const value = clampVolume(NaN);
  assert.equal(Number.isNaN(value), false);
  assert.equal(JSON.parse(JSON.stringify({ value })).value, 0);
});
