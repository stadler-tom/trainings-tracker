import { describe, expect, it } from 'vitest';
import type { AnalysisData } from '../analysis/analysis';
import { DICTIONARY, exercisesCsv, logCsv, parseCsv, planImport, readStrong } from './strong';

const HEADER = 'Datum,Workout-Name,Dauer,Name der Übung,Reihenfolge festlegen,Gewicht,Wiederh.,Entfernung,Sekunden,RPE';
const csv = (...lines: string[]) => [HEADER, ...lines].join('\n');

const sheet = (log: [string, string][] = []): AnalysisData => ({
  apiVersion: '1.13.0', days: [], body: [], settings: { deloadWeeks: 8, weightTarget: 0 },
  muscleGroups: [{ name: 'Quadrizeps' }, { name: 'Rücken' }] as AnalysisData['muscleGroups'],
  exercises: [
    { id: 'E01', name: 'Kniebeuge (Langhantel)', muscleGroup: 'Quadrizeps', type: 'Grundübung', repsMin: 5, repsMax: 8, increment: 2.5, weightType: 'Gesamt', active: true, note: '', barWeight: 20 },
    { id: 'E07', name: 'Latzug', muscleGroup: 'Rücken', type: 'Grundübung', repsMin: 8, repsMax: 12, increment: 5, weightType: 'Gesamt', active: true, note: '', barWeight: null },
  ],
  log: log.map(([date, id]) => [date, 'Beine', id, 1, 60, 8, false, false, false, null, null]),
});

describe('Strong CSV', () => {
  it('parses quoted fields with commas, doubled quotes and semicolon files', () => {
    expect(parseCsv('a,"b, c","d ""e"""\n1,2,3\n')).toEqual([['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
    expect(parseCsv('\uFEFFa;b\r\n1,5;2\r\n')).toEqual([['a', 'b'], ['1,5', '2']]);
  });

  it('keeps work sets and skips warm-ups, drops, cardio, assisted and typos', () => {
    const file = readStrong(csv(
      '2022-11-11 15:15:26,"Nachmittag",1h,"Squat (Barbell)",W,20.0,10.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Squat (Barbell)",1,60.0,8.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Squat (Barbell)",2,60.0,7.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Squat (Barbell)",D,40.0,10.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Walking",1,0,0,1.2,900,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Plank",1,0,0,0,60,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Pull Up (Assisted)",1,28.0,8.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Incline Bench Press (Dumbbell)",1,17.0,4048.0,0,0.0,',
      '2022-11-11 15:15:26,"Nachmittag",1h,"Pull Up",1,0,6.0,0,0.0,',
    ));
    expect(file.sets).toEqual([
      { date: '2022-11-11', exercise: 'Squat (Barbell)', kg: 60, reps: 8 },
      { date: '2022-11-11', exercise: 'Squat (Barbell)', kg: 60, reps: 7 },
      { date: '2022-11-11', exercise: 'Pull Up', kg: 0, reps: 6 },
    ]);
    expect(file.skipped).toEqual({ warmUp: 1, drop: 1, cardio: 2, assisted: 1, typo: 1 });
  });

  it('reads the English export and converts pounds', () => {
    const file = readStrong('Date,Workout Name,Exercise Name,Set Order,Weight,Weight Unit,Reps\n2023-01-02 10:00:00,A,Deadlift (Barbell),1,225,lbs,5\n');
    expect(file.sets).toEqual([{ date: '2023-01-02', exercise: 'Deadlift (Barbell)', kg: 102, reps: 5 }]);
  });

  it('refuses other files', () => {
    expect(() => readStrong('Name;Preis\nApfel;1\n')).toThrow('kein Strong-Export');
  });
});

describe('import plan', () => {
  const file = readStrong(csv(
    '2023-05-01 10:00:00,A,1h,"Squat (Barbell)",1,60,8,0,0,',
    '2023-05-01 10:00:00,A,1h,"Squat (Barbell)",2,60,8,0,0,',
    '2023-05-01 18:00:00,B,1h,"Squat (Barbell)",1,65,5,0,0,',
    '2023-05-01 18:00:00,B,1h,"Lat Pulldown (Cable)",1,50,10,0,0,',
    '2023-05-03 10:00:00,A,1h,"Hack Squat",1,70,10,0,0,',
    '2026-12-01 10:00:00,A,1h,"booty builder",1,40,12,0,0,',
    '2026-12-20 10:00:00,A,1h,"Squat (Barbell)",1,80,5,0,0,',
  ));

  it('leaves out dates the sheet already has and merges workouts of one day', () => {
    const plan = planImport(file, sheet([['2026-12-20', 'E01']]), '2026-12-23');
    expect(plan.skippedDates).toEqual(['2026-12-20']);
    expect(plan.trainings.map((t) => t.date)).toEqual(['2023-05-01', '2023-05-03', '2026-12-01']);
    expect(plan.trainings[0].sets).toEqual([
      { exercise: 'E01', set: 1, kg: 60, reps: 8 }, { exercise: 'E01', set: 2, kg: 60, reps: 8 },
      { exercise: 'E01', set: 3, kg: 65, reps: 5 }, { exercise: 'E07', set: 1, kg: 50, reps: 10 },
    ]);
    expect(plan.newSets).toBe(6);
  });

  it('matches by dictionary and name, creates the rest with dictionary data or defaults', () => {
    const plan = planImport(file, sheet(), '2026-12-23');
    const by = (name: string) => plan.exercises.find((e) => e.name === name)!;
    expect(by('Kniebeuge (Langhantel)')).toMatchObject({ key: 'E01', isNew: false });
    expect(by('Latzug')).toMatchObject({ key: 'E07', isNew: false });
    // in the dictionary, group exists in the sheet; last done 2023 → inactive
    expect(by('Hackenschmidt-Kniebeuge')).toMatchObject({ isNew: true, fromDictionary: true, muscleGroup: 'Quadrizeps', repsMin: 8, active: false });
    // own name in Strong: kept, no muscle group, done 3 weeks ago → active
    expect(by('booty builder')).toMatchObject({ isNew: true, fromDictionary: false, muscleGroup: '', type: 'Isolation', active: true });
    expect(plan.exercises.slice(0, 2).every((e) => e.isNew)).toBe(true);
  });

  it('exports log rows and new exercises for a German sheet', () => {
    const data = sheet();
    const plan = planImport(file, data, '2026-12-23');
    const log = logCsv(plan, data).replace('\uFEFF', '').split('\r\n');
    expect(log[0]).toBe('Datum;Tag;Übungs-ID;Übung;Muskelgruppe;Satz;kg;Wdh;Versagen;Deload;Gespeichert am;Notiz;1RM-Test;Eingeschränkt;Drop');
    expect(log[1]).toBe('01.05.2023;Strong-Import;E01;Kniebeuge (Langhantel);Quadrizeps;1;60;8;;;;Import Strong;;;');
    const ex = exercisesCsv(plan, data).replace('\uFEFF', '').split('\r\n');
    expect(ex.slice(1, 3)).toEqual([
      'E08;booty builder;;Isolation;8;12;2,5;Gesamt;ja;;',
      'E09;Hackenschmidt-Kniebeuge;Quadrizeps;Grundübung;8;12;5;Gesamt;nein;;',
    ]);
    // the log uses the same new IDs
    expect(log.some((l) => l.startsWith('03.05.2023;Strong-Import;E09;'))).toBe(true);
  });
});

describe('dictionary in appsettings.json', () => {
  it('every entry is complete', () => {
    const types = ['Grundübung', 'Isolation', 'Aufwärmen'];
    const weights = ['Gesamt', 'pro Hand', 'pro Seite', 'Zusatzgewicht'];
    for (const [strong, e] of Object.entries(DICTIONARY.exercises)) {
      expect(e.name, strong).toBeTruthy();
      expect(types, strong).toContain(e.type);
      expect(weights, strong).toContain(e.weight);
      expect(e.reps.length === 2 && e.reps[0] >= 1 && e.reps[1] >= e.reps[0], strong).toBe(true);
      expect(e.step > 0, strong).toBe(true);
      expect(typeof e.group, strong).toBe('string');
    }
    expect(DICTIONARY.skip.every((s) => typeof s === 'string' && s)).toBe(true);
  });
});
