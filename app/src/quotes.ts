// Gym quotes shown when a training day starts. One quote per line in quotes.txt: "Text" - Author
import raw from './quotes.txt?raw';

export interface Quote { text: string; author: string }

export function parseQuotes(source: string): Quote[] {
  return source.split('\n').flatMap((line) => {
    const match = line.trim().match(/^["„“](.+)["“”]\s*-\s*(.+)$/);
    return match ? [{ text: match[1].trim(), author: match[2].trim() }] : [];
  });
}

const quotes = parseQuotes(raw);

export function randomQuote(): Quote | undefined {
  return quotes.length ? quotes[Math.floor(Math.random() * quotes.length)] : undefined;
}
