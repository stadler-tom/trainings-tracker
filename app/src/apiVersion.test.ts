import { describe, expect, it } from 'vitest';
import { LATEST_API_VERSION, MIN_API_VERSION, isOlderVersion } from './api';
import source from '../../api/Api.gs?raw';

describe('script versions', () => {
  it('LATEST_API_VERSION is the version in api/Api.gs', () => {
    expect(/const API_VERSION = '([\d.]+)'/.exec(source)?.[1]).toBe(LATEST_API_VERSION);
  });
  it('the minimum is not newer than the latest', () => {
    expect(isOlderVersion(LATEST_API_VERSION, MIN_API_VERSION)).toBe(false);
  });
});
