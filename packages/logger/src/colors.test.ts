import { blue, bold, red } from './colors.js';

test('wraps text in the ANSI codes for its colour', () => {
  expect(red('stop').toAnsi()).toBe('\x1b[31mstop\x1b[39m');
  expect(bold('stop').toAnsi()).toBe('\x1b[1mstop\x1b[22m');
  expect(blue.bold('go').toAnsi()).toBe('\x1b[34m\x1b[1mgo\x1b[22m\x1b[39m');
});

test('does not throw for a value with no text', () => {
  expect(red(Object.create(null)).text).toBe('[Unprintable]');
  expect(red.bold(Object.create(null)).text).toBe('[Unprintable]');
  expect(bold(Object.create(null)).text).toBe('[Unprintable]');
});

test('is plain text in a template string', () => {
  expect(`${red('Failed:')} login`).toBe('Failed: login');
});
