// Gym quotes shown when a training day starts; maintained in appsettings.json under "quotes".
import settings from './appsettings.json';

export interface Quote { text: string; author: string }

/** Quotes with text and author; incomplete entries are skipped. */
export function readQuotes(raw: unknown): Quote[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((q) => {
    const text = typeof q?.text === 'string' ? q.text.trim() : '';
    const author = typeof q?.author === 'string' ? q.author.trim() : '';
    return text && author ? [{ text, author }] : [];
  });
}

const quotes = readQuotes(settings.quotes);

export function randomQuote(): Quote | undefined {
  return quotes.length ? quotes[Math.floor(Math.random() * quotes.length)] : undefined;
}
