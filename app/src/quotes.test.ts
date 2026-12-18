import { describe, expect, it } from 'vitest';
import { parseQuotes, randomQuote } from './quotes';

describe('quotes', () => {
  it('parses "Text" - Author lines, also German quotes and missing spaces', () => {
    expect(parseQuotes('"Let\'s Grow!!!" - Ernesto\n\n„Sauber!“ -Sophie\nkaputt')).toEqual([
      { text: "Let's Grow!!!", author: 'Ernesto' },
      { text: 'Sauber!', author: 'Sophie' },
    ]);
  });
  it('keeps a hyphen inside the text', () => {
    expect(parseQuotes('"Ein-Satz - mit Strich" - Tom')).toEqual([{ text: 'Ein-Satz - mit Strich', author: 'Tom' }]);
  });
  it('picks one of the shipped quotes', () => {
    expect(randomQuote()?.author).toBeTruthy();
  });
});
