import { describe, expect, it } from 'vitest';
import { BAR_HOLD, barAt, estimateMs, likelyCold } from './progress';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const history = (lastMinutesAgo: number, warm: number[] = [], cold: number[] = []) =>
  ({ warm: { getAnalysis: warm }, cold: { getAnalysis: cold }, lastAt: NOW - lastMinutesAgo * 60_000 });

describe('estimated loading bar', () => {
  it('uses the median of the last warm calls', () => {
    expect(estimateMs('getAnalysis', NOW, history(2, [1000, 5000, 1200, 1100, 1300]))).toBe(1200);
    expect(estimateMs('getAnalysis', NOW, history(2, [1000, 2000]))).toBe(1500);
  });

  it('expects a cold start after 10 minutes without a call', () => {
    expect(likelyCold(NOW, history(11))).toBe(true);
    expect(likelyCold(NOW, history(5))).toBe(false);
    expect(estimateMs('getAnalysis', NOW, history(30, [1000], [4000, 5000, 4200]))).toBe(4200);
    expect(estimateMs('getAnalysis', NOW, history(30, [1000]))).toBe(1800);   // no cold measurement yet: warm × 1.8
  });

  it('starts with 3 s, a cold one longer', () => {
    expect(estimateMs('saveTraining', NOW, history(2))).toBe(3000);
    expect(estimateMs('saveTraining', NOW, { warm: {}, cold: {}, lastAt: 0 })).toBe(5400);
  });

  it('runs fast first, slower later and waits before the end', () => {
    expect(barAt(0, 2000)).toBe(0);
    expect(barAt(500, 2000)).toBeGreaterThan(0.4);
    expect(barAt(2000, 2000)).toBeCloseTo(BAR_HOLD);
    expect(barAt(10_000, 2000)).toBeCloseTo(BAR_HOLD);
  });
});
