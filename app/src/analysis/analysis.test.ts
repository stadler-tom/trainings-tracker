import { describe, expect, it } from 'vitest';
import type { Exercise } from '../api';
import { exerciseStats, nextTraining, weeklySets, type AnalysisData, type LogRow } from './analysis';

const bench: Exercise = { id: 'E06', name: 'Bankdrücken', muscleGroup: 'Brust', type: 'Grundübung', repsMin: 6, repsMax: 10,
  increment: 2.5, weightType: 'Gesamt', active: true, note: '', barWeight: 20 };
const pullUp: Exercise = { ...bench, id: 'E13', name: 'Klimmzüge', muscleGroup: 'Rücken', weightType: 'Zusatzgewicht' };
const warmUp: Exercise = { ...bench, id: 'E26', name: 'Außenrotation', muscleGroup: 'Rotatorenmanschette', type: 'Aufwärmen' };

/** One session: sets with the same weight. */
const session = (date: string, id: string, kg: number, reps: number[], opts: { deload?: boolean; test?: boolean; day?: string } = {}): LogRow[] =>
  reps.map((r, i) => [date, opts.day ?? 'Push', id, i + 1, kg, r, false, opts.deload ?? false, opts.test ?? false]);

describe('exerciseStats', () => {
  const log = [
    ...session('2026-10-01', 'E06', 80, [8, 8, 7]),
    ...session('2026-10-08', 'E06', 80, [9, 8, 8]),     // record
    ...session('2026-10-10', 'E06', 100, [1], { test: true }),
    ...session('2026-10-15', 'E06', 60, [8, 8], { deload: true }),
    ...session('2026-10-22', 'E06', 80, [9, 9, 8]),
  ];
  const s = exerciseStats(bench, log, []);
  it('keeps 1RM tests out of the sessions and records', () => {
    expect(s.tests).toEqual([{ date: '2026-10-10', kg: 100 }]);
    expect(s.sessions.map((x) => x.date)).toEqual(['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22']);
    expect(s.best?.date).toBe('2026-10-08');
    expect(s.history.bestTest).toEqual({ date: '2026-10-10', kg: 100 });
  });
  it('marks records against earlier regular sessions only, never the first or a deload', () => {
    expect(s.sessions.map((x) => x.isRecord)).toEqual([false, true, false, false]);
  });
  it('the last regular session drives the next training (deload ignored)', () => {
    expect(s.history.lastSession?.date).toBe('2026-10-22');
    expect(nextTraining(s)).toEqual({ kg: '80 kg', hint: 'Steigt auf 82,5 kg, wenn ein Satz 10 Wdh schafft und alle Sätze mind. 6.' });
  });
  it('volume is kg × reps, like the app', () => {
    expect(s.sessions[0].volume).toBe(80 * 23);
  });
});

describe('status', () => {
  it('jump when rule 2 is met', () => {
    const s = exerciseStats(bench, [...session('2026-10-01', 'E06', 80, [8, 8]), ...session('2026-10-08', 'E06', 80, [10, 9, 8])], []);
    expect(s.status).toBe('jump');
    expect(nextTraining(s).kg).toBe('82,5 kg (neu)');
  });
  it('stalled after 3 regular sessions without a new best', () => {
    const log = ['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22'].flatMap((d, i) =>
      session(d, 'E06', 80, i === 0 ? [9, 9] : [8, 8]));
    expect(exerciseStats(bench, log, []).status).toBe('stalled');
  });
  it('rising with a recent record, new with one session', () => {
    expect(exerciseStats(bench, [...session('2026-10-01', 'E06', 80, [7]), ...session('2026-10-08', 'E06', 80, [8])], []).status).toBe('rising');
    expect(exerciseStats(bench, session('2026-10-01', 'E06', 80, [7]), []).status).toBe('new');
  });
});

describe('added weight', () => {
  it('counts the body weight of that day in the e1RM', () => {
    const body = [{ date: '2026-09-30', weight: 90, waist: null }, { date: '2026-10-07', weight: 88, waist: null }];
    const s = exerciseStats(pullUp, [...session('2026-10-01', 'E13', 10, [6]), ...session('2026-10-08', 'E13', 10, [6])], body);
    expect(s.sessions.map((x) => Math.round(x.e1rm * 10) / 10)).toEqual([120, 117.6]);
  });
});

describe('weeklySets', () => {
  const data: AnalysisData = {
    apiVersion: '1.7.0', days: [], body: [], settings: { deloadWeeks: 8, weightTarget: -0.5 },
    exercises: [bench, pullUp, warmUp],
    muscleGroups: [{ name: 'Brust', setsMin: 10, setsMax: 16 }, { name: 'Bauch', setsMin: null, setsMax: null }],
    log: [
      ...session('2026-11-02', 'E06', 80, [8, 8, 8]),
      ...session('2026-11-03', 'E06', 100, [1], { test: true }),
      ...session('2026-11-03', 'E26', 5, [15, 15]),
      ...session('2026-11-05', 'E13', 0, [8, 8], { deload: true }),
      ...session('2026-11-10', 'E06', 80, [8]),
    ],
  };
  const result = weeklySets(data, ['2026-11-02', '2026-11-09']);
  it('counts working sets per current group and week, without tests and warm-ups', () => {
    expect(result.get('Brust')!.map((w) => w.sets)).toEqual([3, 1]);
    expect(result.get('Rücken')!.map((w) => w.sets)).toEqual([2, 0]);
    expect(result.has('Rotatorenmanschette')).toBe(false);
  });
  it('lists every group of the sheet, also without sets, and marks deload weeks', () => {
    expect(result.get('Bauch')!.map((w) => w.sets)).toEqual([0, 0]);
    expect(result.get('Brust')!.map((w) => w.deload)).toEqual([true, false]);
  });
});

describe('rangeStart', () => {
  it('counts back from today, "Gesamt" starts at the first data', async () => {
    const { rangeStart } = await import('./analysis');
    expect(rangeStart('3m', '2026-11-18', '2025-01-01')).toBe('2026-08-20');
    expect(rangeStart('1m', '2026-11-18', '2025-01-01')).toBe('2026-10-20');
    expect(rangeStart('all', '2026-11-18', '2025-01-01')).toBe('2025-01-01');
    expect(rangeStart('all', '2026-11-18', undefined)).toBe('2026-11-18');
  });
});

describe('1.8: Eingeschränkt and weight per set', () => {
  it('a limited session stays out of the progression but in the sessions', async () => {
    const { exerciseStats, weeklySets } = await import('./analysis');
    const log: LogRow[] = [
      ...session('2026-10-01', 'E06', 80, [8, 8]),
      ...session('2026-10-08', 'E06', 90, [6, 2]).map((r) => [...r.slice(0, 9), 'Schulter'] as unknown as LogRow),
    ];
    const s = exerciseStats(bench, log, []);
    expect(s.sessions.map((x) => x.limited)).toEqual([null, 'Schulter']);
    expect(s.regular.map((x) => x.date)).toEqual(['2026-10-01']);
    expect(s.best?.date).toBe('2026-10-01');
    expect(s.sessions[1].isRecord).toBe(false);
    const data = { apiVersion: '1.8.0', days: [], body: [], settings: { deloadWeeks: 8, weightTarget: 0 }, exercises: [bench],
      muscleGroups: [{ name: 'Brust', setsMin: 10, setsMax: 16 }], log };
    expect(weeklySets(data, ['2026-09-28', '2026-10-05']).get('Brust')!.map((w) => w.sets)).toEqual([2, 2]);
  });
  it('per-set next training with the sets of the day sheet; sessionText with different weights', async () => {
    const { exerciseStats, nextTraining, perSetCount, sessionText } = await import('./analysis');
    const log: LogRow[] = [[ '2026-10-01', 'Push', 'E06', 1, 80, 10, false, false, false, null ], [ '2026-10-01', 'Push', 'E06', 2, 75, 8, false, false, false, null ]];
    const s = exerciseStats(bench, log, []);
    const data = { apiVersion: '1.8.0', body: [], exercises: [bench], muscleGroups: [], log,
      settings: { deloadWeeks: 8, weightTarget: 0, perSetWeight: 'ja' },
      days: [{ name: 'Push', exerciseIds: ['E06'], slots: [{ id: 'E06', sets: 3 }] }] };
    expect(perSetCount(data, s)).toBe(3);
    expect(nextTraining(s, 3).kg).toBe('Satz 1: 82,5 kg · Satz 2–3: 75 kg');
    expect(perSetCount({ ...data, settings: { ...data.settings, perSetWeight: 'nein' } }, s)).toBeNull();
    expect(sessionText(s.sessions[0])).toBe('80/75 kg × 10/8');
  });
});

describe('drop sets (API 1.10.0)', () => {
  const drop = (date: string, kg: number, reps: number, n: number): LogRow =>
    [date, 'Push', 'E06', 3, kg, reps, false, false, false, null, n];
  const log: LogRow[] = [
    ...session('2026-11-02', 'E06', 80, [8, 8, 7]),
    ...session('2026-11-09', 'E06', 80, [10, 9, 8]), drop('2026-11-09', 60, 8, 1), drop('2026-11-09', 45, 8, 2),
  ];
  const s = exerciseStats(bench, log, []);
  const last = s.sessions[1];
  it('drops stay out of the sets and the e1RM, but count for the volume', () => {
    expect(last.reps).toEqual([10, 9, 8]);
    expect(last.drops).toEqual([{ kg: 60, reps: 8 }, { kg: 45, reps: 8 }]);
    expect(last.volume).toBe(80 * 27 + 60 * 8 + 45 * 8);
    expect(last.e1rm).toBeCloseTo(80 * (1 + 10 / 30));
  });
  it('the progression sees only the normal sets', () => {
    expect(s.history.lastSession?.sets.map((x) => x.reps)).toEqual([10, 9, 8]);
    expect(nextTraining(s).kg).toBe('82,5 kg (neu)');
  });
  it('the session text names the drops', async () => {
    const { sessionText } = await import('./analysis');
    expect(sessionText(last)).toBe('80 kg × 10/9/8 + Drop 60 kg × 8, 45 kg × 8');
  });
  it('drops do not count as sets of the week', () => {
    const data = { apiVersion: '1.10.0', days: [], exercises: [bench], muscleGroups: [{ name: 'Brust', setsMin: 10, setsMax: 16 }],
      log, body: [], settings: { deloadWeeks: 8, weightTarget: -0.5 } } as AnalysisData;
    expect(weeklySets(data, ['2026-11-02', '2026-11-09']).get('Brust')!.map((w) => w.sets)).toEqual([3, 3]);
  });
});

describe('loess', () => {
  const days = (values: number[]) => values.map((value, i) => ({ date: `2026-10-${String(i * 3 + 1).padStart(2, '0')}`, value }));

  it('lies in the middle of a steady rise, not below all points', async () => {
    const { loess } = await import('./analysis');
    const data = days([65, 68.5, 75, 75.2, 82.5, 84, 84.6]);
    const trend = loess(data, 7);
    expect(trend.some((p, i) => p.value > data[i].value)).toBe(true);
    expect(trend.some((p, i) => p.value < data[i].value)).toBe(true);
    expect(Math.abs(trend[6].value - 84.6)).toBeLessThan(3);   // no lag at the newest point
  });

  it('reproduces a straight line and a constant exactly', async () => {
    const { loess } = await import('./analysis');
    loess(days([80, 82, 84, 86, 88, 90]), 5).forEach((p, i) => expect(p.value).toBeCloseTo(80 + 2 * i, 6));
    loess(days([90, 90, 90]), 7).forEach((p) => expect(p.value).toBeCloseTo(90, 6));
  });

  it('handles one point', async () => {
    const { loess } = await import('./analysis');
    expect(loess(days([77]), 7)).toEqual([{ date: '2026-10-01', value: 77 }]);
  });
});

describe('status: rising, new weight, falling', () => {
  // bench 6–10 reps: no jump is due as long as no set reaches 10
  it('a lower e1RM right after a weight jump is "Neues Gewicht", not "Steigt"', () => {
    const log = [...session('2026-11-01', 'E06', 80, [9, 9, 8]), ...session('2026-11-08', 'E06', 85, [6, 6, 5])];
    expect(exerciseStats(bench, log, [], '2026-11-10').status).toBe('newWeight');
  });
  it('a jump that already beats the old e1RM is rising', () => {
    const log = [...session('2026-11-01', 'E06', 80, [7, 7]), ...session('2026-11-08', 'E06', 85, [8, 7])];
    expect(exerciseStats(bench, log, [], '2026-11-10').status).toBe('rising');
  });
  it('more than 3 % below 6 weeks ago without a jump is falling', () => {
    const log = [
      ...session('2026-10-01', 'E06', 80, [9, 9]), ...session('2026-11-20', 'E06', 80, [9, 8]),
      ...session('2026-11-27', 'E06', 77.5, [7, 7]),
    ];
    expect(exerciseStats(bench, log, [], '2026-11-28').status).toBe('falling');
  });
  it('a small dip stays rising', () => {
    const log = [...session('2026-10-01', 'E06', 80, [9, 9]), ...session('2026-11-20', 'E06', 80, [8, 8])];
    expect(exerciseStats(bench, log, [], '2026-11-28').status).toBe('rising');
  });
  it('the jump explains the dip only for 2 sessions', () => {
    const log = [
      ...session('2026-10-01', 'E06', 80, [9, 9]), ...session('2026-11-06', 'E06', 85, [6, 6]),
      ...session('2026-11-13', 'E06', 85, [6, 5]), ...session('2026-11-20', 'E06', 85, [5, 5]),
    ];
    expect(exerciseStats(bench, log, [], '2026-11-21').status).toBe('falling');
  });
});
