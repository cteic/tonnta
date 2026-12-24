import { describe, expect, it } from 'vitest';

import { thousandths } from './format';

describe('thousandths', () => {
  it('keeps a value that already has three decimal places or fewer', () => {
    expect(thousandths(0)).toBe(0);
    expect(thousandths(12)).toBe(12);
    expect(thousandths(1.25)).toBe(1.25);
    expect(thousandths(0.125)).toBe(0.125);
  });

  it('rounds the fourth decimal place down below a half and up from a half', () => {
    expect(thousandths(1.2344)).toBe(1.234);
    expect(thousandths(1.2346)).toBe(1.235);
    expect(thousandths(0.0005)).toBe(0.001);
    expect(thousandths(0.0004)).toBe(0);
  });

  it('rounds a negative value towards the nearer thousandth', () => {
    expect(thousandths(-1.2346)).toBe(-1.235);
    expect(thousandths(-1.2344)).toBe(-1.234);
  });
});
