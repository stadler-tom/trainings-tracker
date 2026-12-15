import { describe, expect, it } from 'vitest';
import { isCurlBar, plateLook, splitAtCollar } from './plates';

describe('plate diagram data', () => {
  it('puts plates from 2.5 kg inside the collar and smaller ones outside', () => {
    expect(splitAtCollar([25, 20, 2.5, 2, 0.5])).toEqual({ inside: [25, 20, 2.5], outside: [2, 0.5] });
  });

  it('uses competition colours and draws unknown weights gray', () => {
    expect(plateLook(25).color).toBe(plateLook(2.5).color);
    expect(plateLook(20).height).toBeGreaterThan(plateLook(2).height);
    expect(plateLook(1.25).color).toBe('#9ca3af');
  });

  it('keeps every plate wide enough for its label', () => {
    [25, 20, 15, 10, 5, 2.5, 2, 1.5, 1, 0.5, 1.25].forEach((kg) => expect(plateLook(kg).width).toBeGreaterThanOrEqual(16));
  });

  it('draws bars under 10 kg as SZ bar, the Smith machine as normal bar', () => {
    expect(isCurlBar(7.5)).toBe(true);
    expect(isCurlBar(10)).toBe(false);
    expect(isCurlBar(0)).toBe(false);
  });
});
