import { describe, expect, it } from 'vitest';
import settings from '../appsettings.json';
import { normalize, readAbbreviations, searchItems, searchScore, typoDistance } from './search';

const EXERCISES = [
  { name: 'Kniebeuge (Langhantel)', muscleGroup: 'Quadrizeps' },
  { name: 'Bizeps-Curls (Kabel)', muscleGroup: 'Bizeps' },
  { name: 'Rudern Kurzhantel brustgestützt', muscleGroup: 'Rücken' },
  { name: 'Latzug', muscleGroup: 'Rücken' },
  { name: 'Bankdrücken (Multipresse)', muscleGroup: 'Brust' },
  { name: 'Beinstrecker', muscleGroup: 'Quadrizeps' },
  { name: 'Preacher Curls KH', muscleGroup: 'Bizeps' },
];
const find = (search: string) => searchItems(EXERCISES, search, (e) => [e.name, e.muscleGroup]).map((e) => e.name);

describe('forgiving search', () => {
  it('normalizes case, umlauts and punctuation', () => {
    expect(normalize('Bizeps-Curls (Kabel)')).toBe('bizeps curls kabel');
    expect(normalize('Rücken  ß')).toBe('ruecken ss');
  });

  it('counts a swap of neighbouring letters as one typo', () => {
    expect(typoDistance('kniebuege', 'kniebeuge')).toBe(1);
    expect(typoDistance('latzgu', 'latzug')).toBe(1);
  });

  it('matches words in any order and word beginnings', () => {
    expect(find('curls bizeps')).toContain('Bizeps-Curls (Kabel)');
    expect(find('kniebe')).toEqual(['Kniebeuge (Langhantel)']);
  });

  it('finds parts of compound words and umlauts typed as ae/oe/ue', () => {
    expect(find('hantel')).toEqual(['Kniebeuge (Langhantel)', 'Rudern Kurzhantel brustgestützt', 'Preacher Curls KH']);
    // whole words rank before the part inside "Bankdrücken"
    expect(find('ruecken')).toEqual(['Rudern Kurzhantel brustgestützt', 'Latzug', 'Bankdrücken (Multipresse)']);
    expect(find('bankdrucken')).toEqual(['Bankdrücken (Multipresse)']);
  });

  it('forgives small typos', () => {
    expect(find('kniebuege')).toEqual(['Kniebeuge (Langhantel)']);
    expect(find('latzgu')).toEqual(['Latzug']);
    expect(find('bankdrücke')).toEqual(['Bankdrücken (Multipresse)']);
    expect(find('beinstreker')).toEqual(['Beinstrecker']);
  });

  it('keeps short words strict', () => {
    expect(find('bank')).toEqual(['Bankdrücken (Multipresse)']);
    expect(find('xyz')).toEqual([]);
  });

  it('expands gym abbreviations and still finds them written out', () => {
    expect(find('rudern kh')).toEqual(['Rudern Kurzhantel brustgestützt']);
    expect(find('kh')).toEqual(['Rudern Kurzhantel brustgestützt', 'Preacher Curls KH']);
    expect(find('sm')).toEqual(['Bankdrücken (Multipresse)']);
    expect(find('preacher kurzhantel')).toEqual(['Preacher Curls KH']);
  });

  it('ranks exact words before beginnings before typos', () => {
    expect(find('curls')).toEqual(['Bizeps-Curls (Kabel)', 'Preacher Curls KH']);
    expect(searchScore('latzug', 'Latzug')).toBe(0);
    expect(searchScore('latz', 'Latzug')).toBe(1);
    expect(searchScore('latzgu', 'Latzug')).toBe(3);
  });

  it('needs every typed word', () => {
    expect(find('curls langhantel')).toEqual([]);
    expect(find('')).toHaveLength(EXERCISES.length);
  });

  it('reads the abbreviations from appsettings.json: every key maps to at least one word', () => {
    const read = readAbbreviations(settings.abbreviations);
    expect(Object.keys(read).length).toBe(Object.keys(settings.abbreviations).length);
    expect(read.kh).toEqual(['kurzhantel']);
    expect(readAbbreviations({ 'S Z': 'SZ-Stange', LH: ['Langhantel', 'Hantelstange'] })).toEqual({ sz: ['sz', 'stange'], lh: ['langhantel', 'hantelstange'] });
  });
});
