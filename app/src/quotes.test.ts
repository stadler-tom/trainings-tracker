import { describe, expect, it } from 'vitest';
import settings from './appsettings.json';
import { randomQuote, readQuotes } from './quotes';

describe('quotes', () => {
  it('reads quotes with text and author, skips incomplete ones', () => {
    expect(readQuotes([{ text: " Let's Grow!!! ", author: 'Ernesto' }, { text: 'ohne Autor' }, { author: 'Tom' }, 'kaputt'])).toEqual([
      { text: "Let's Grow!!!", author: 'Ernesto' },
    ]);
    expect(readQuotes(undefined)).toEqual([]);
  });
  it('every shipped quote in appsettings.json is complete', () => {
    expect(readQuotes(settings.quotes)).toHaveLength(settings.quotes.length);
  });
  it('picks one of the shipped quotes', () => {
    expect(randomQuote()?.author).toBeTruthy();
  });
});
