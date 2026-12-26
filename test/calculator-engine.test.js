'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../calculator-engine.js');

test('basic arithmetic and floating-point cleanup', () => {
  assert.equal(Engine.evaluate('0.1 + 0.2'), 0.3);
  assert.equal(Engine.evaluate('12 − 4.5'), 7.5);
  assert.equal(Engine.evaluate('6 × 7'), 42);
  assert.equal(Engine.evaluate('22 ÷ 4'), 5.5);
});

test('operator precedence and parentheses', () => {
  assert.equal(Engine.evaluate('2 + 3 × 4'), 14);
  assert.equal(Engine.evaluate('(2 + 3) × 4'), 20);
  assert.equal(Engine.evaluate('2 ^ 3 ^ 2'), 512);
  assert.equal(Engine.evaluate('2(3 + 4)'), 14);
});

test('unary negation, percentage, and factorial', () => {
  assert.equal(Engine.evaluate('-5 + 12'), 7);
  assert.equal(Engine.evaluate('200 × 15%'), 30);
  assert.equal(Engine.evaluate('5!'), 120);
});

test('scientific functions in degree and radian modes', () => {
  assert.equal(Engine.evaluate('sin(30)', { angleMode: 'deg' }), 0.5);
  assert.equal(Engine.evaluate('cos(60)', { angleMode: 'deg' }), 0.5);
  assert.equal(Engine.evaluate('tan(45)', { angleMode: 'deg' }), 1);
  assert.equal(Engine.evaluate('sin(pi / 2)', { angleMode: 'rad' }), 1);
  assert.equal(Engine.evaluate('√(144)'), 12);
  assert.equal(Engine.evaluate('log(1000)'), 3);
  assert.equal(Engine.evaluate('ln(e)'), 1);
});

test('error cases throw clean messages', () => {
  assert.throws(() => Engine.evaluate('10 ÷ 0'), /divide by zero/i);
  assert.throws(() => Engine.evaluate('√(-4)'), /square root/i);
  assert.throws(() => Engine.evaluate('tan(90)', { angleMode: 'deg' }), /tangent/i);
  assert.throws(() => Engine.evaluate('ln(0)'), /logarithm/i);
});

test('auto-balances unclosed parentheses and formats display values', () => {
  assert.equal(Engine.balanceParentheses('sin(30'), 'sin(30)');
  assert.equal(Engine.formatDisplayNumber(1234567.89), '1,234,567.89');
  assert.equal(Engine.formatDisplayNumber(-0), '0');
});
