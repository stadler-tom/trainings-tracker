import { describe, expect, it } from 'vitest';
import { parseNumber } from './countUp';

describe('count-up number parsing', () => {
  it('finds the first German number and keeps the rest', () => {
    expect(parseNumber('+1.234,5 kg')).toEqual({ before: '+', after: ' kg', value: 1234.5, decimals: 1, grouping: true });
    expect(parseNumber('85 kg (neu)')).toMatchObject({ before: '', after: ' kg (neu)', value: 85, decimals: 0 });
    expect(parseNumber('−1,2 kg/Woche')).toMatchObject({ before: '−', value: 1.2, decimals: 1 });
    expect(parseNumber('82,5 kg × 10/8/8')).toMatchObject({ value: 82.5, after: ' kg × 10/8/8' });
  });
  it('no number: nothing to roll', () => {
    expect(parseNumber('–')).toBeNull();
  });
});
