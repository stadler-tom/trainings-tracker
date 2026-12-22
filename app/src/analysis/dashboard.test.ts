import { describe, expect, it } from 'vitest';
import { exerciseStats, type AnalysisData, type LogRow } from './analysis';
import type { Exercise } from '../api';
import { addDays } from '../format';
import { adherence, monthCalendar, dayVolumes, deloadText, groupSets, latestRecords, lifetime, plannedPerWeek, pushPull, strengthSum, weekStatus } from './dashboard';

const ex = (id: string, name: string, muscleGroup: string, type = 'Grundübung'): Exercise => ({
  id, name, muscleGroup, type, repsMin: 5, repsMax: 8, increment: 2.5, barWeight: 20, weightType: 'Gesamt', active: true,
} as Exercise);
const squat = ex('E01', 'Kniebeuge', 'Beine');
const bench = ex('E02', 'Bankdrücken', 'Brust');
const row = ex('E03', 'Rudern', 'Rücken');
const curl = ex('E04', 'Curls', 'Bizeps', 'Isolation');

// one set row: [date, day, id, set, kg, reps, failure, deload, test]
const set = (date: string, day: string, id: string, kg: number, reps: number, n = 1, deload = false): LogRow =>
  [date, day, id, n, kg, reps, false, deload, false];

function make(log: LogRow[], extra: Partial<AnalysisData> = {}): AnalysisData {
  return {
    apiVersion: '1.12.0',
    days: [
      { name: 'Beine', exerciseIds: ['E01'], weekdays: [1] },
      { name: 'Push', exerciseIds: ['E02'], weekdays: [2] },
      { name: 'Pull', exerciseIds: ['E03', 'E04'], weekdays: [4] },
    ],
    exercises: [squat, bench, row, curl],
    muscleGroups: [
      { name: 'Beine', setsMin: 2, setsMax: 6 }, { name: 'Brust', setsMin: 2, setsMax: 6 },
      { name: 'Rücken', setsMin: 2, setsMax: 6 }, { name: 'Bizeps', setsMin: 2, setsMax: 6 },
    ],
    log, body: [], settings: { deloadWeeks: 8, weightTarget: -0.5 },
    ...extra,
  } as AnalysisData;
}
const statsOf = (data: AnalysisData) => new Map(data.exercises.map((e) => [e.id, exerciseStats(e, data.log, data.body)]));

// a full week from Monday: Beine Mo, Push Di, Pull Do
function week(monday: string, kg = 100): LogRow[] {
  return [
    set(monday, 'Beine', 'E01', kg, 6, 1), set(monday, 'Beine', 'E01', kg, 6, 2),
    set(addDays(monday, 1), 'Push', 'E02', kg - 20, 6, 1), set(addDays(monday, 1), 'Push', 'E02', kg - 20, 6, 2),
    set(addDays(monday, 3), 'Pull', 'E03', kg - 30, 8, 1), set(addDays(monday, 3), 'Pull', 'E04', 15, 10, 1),
  ];
}

describe('week status', () => {
  const today = '2026-12-22';                       // Tuesday
  it('ticks off the trained days, names the missing ones and counts the streak', () => {
    const log = [...week('2026-12-01'), ...week('2026-12-08'), ...week('2026-12-15'),
      set('2026-12-21', 'Beine', 'E01', 102.5, 6)];
    const s = weekStatus(make(log), today);
    expect(plannedPerWeek(make(log))).toBe(3);
    expect(s.done).toBe(1);
    expect(s.slots.map((x) => `${x.label}${x.done ? ' ✓' : ''}`)).toEqual(['Mo Beine ✓', 'Di Push', 'Do Pull']);
    expect(s.missing).toEqual(['Push', 'Pull']);
    expect(s.streak).toBe(3);
  });
  it('a week with a missing training breaks the streak', () => {
    const log = [...week('2026-12-01'), ...week('2026-12-08').slice(0, 2), ...week('2026-12-15')];
    expect(weekStatus(make(log), today).streak).toBe(1);
  });
  it('deload: weeks left from the last deload, due at the setting', () => {
    const log = [...week('2026-10-05', 80).map((r) => { const x = [...r] as LogRow; x[7] = true; return x; }), ...week('2026-10-12'), ...week('2026-12-15')];
    expect(deloadText(make(log), '2026-11-02')).toBe('Deload in 5 Wochen');
    expect(deloadText(make(log), today)).toBe('Deload in 7 Wochen');   // the break of 4+ weeks counts as a deload
    const steady = [...week('2026-10-05', 80).map((r) => { const x = [...r] as LogRow; x[7] = true; return x; }),
      ...Array.from({ length: 10 }, (_, i) => week(addDays('2026-10-12', 7 * i))).flat()];
    expect(deloadText(make(steady), today)).toBe('Deload fällig');
  });
});

describe('key figures', () => {
  const today = '2026-12-22';
  it('adherence: trainings against the plan over the full weeks, each week capped', () => {
    const log = [...week('2026-12-01'), ...week('2026-12-08').slice(0, 2), ...week('2026-12-15'), set('2026-12-19', 'Push', 'E02', 80, 6)];
    const a = adherence(make(log), today)!;
    expect([a.done, a.planned, a.percent]).toEqual([7, 9, 78]);
    expect(a.weeks.map((w) => [w.week, w.done, w.missing])).toEqual([
      ['2026-12-14', 4, []], ['2026-12-07', 1, ['Push', 'Pull']], ['2026-11-30', 3, []]]);
  });
  it('strength sum: current e1RM of the planned basic exercises and the change against 6 weeks ago', () => {
    const log = [...week('2026-11-02', 100), ...week('2026-12-15', 110)];
    const data = make(log);
    const s = strengthSum(data, statsOf(data), today)!;
    expect(s.count).toBe(3);                          // curls are isolation
    expect(s.sum).toBeCloseTo(110 * 1.2 + 90 * 1.2 + 80 * (1 + 8 / 30), 5);
    expect(s.change).toBeGreaterThan(0);
  });
  it('push : pull by muscle group names, drop sets and tests left out', () => {
    const log: LogRow[] = [...week('2026-12-15'), ['2026-12-16', 'Push', 'E02', 3, 40, 8, false, false, false, null, 1]];
    const p = pushPull(make(log), today);
    expect([p.push, p.pull]).toEqual([2, 2]);
    expect(p.ratio).toBe(1);
  });
  it('sets per muscle group against the targets', () => {
    const g = groupSets(make(week('2026-12-15')), '2026-12-15', today);
    expect(g.find((x) => x.group === 'Rücken')).toMatchObject({ sets: 1, state: 'under' });
    expect(g.find((x) => x.group === 'Beine')).toMatchObject({ sets: 2, state: 'in' });
  });
});

describe('calendar, volumes, records, lifetime', () => {
  const today = '2026-12-22';
  it('month calendar: weeks Monday to Sunday, trained days, deload and planned days', () => {
    const log = [...week('2026-12-07'), set('2026-12-14', 'Beine', 'E01', 60, 6, 1, true)];
    const c = monthCalendar(make(log), '2026-12', today);
    expect(c.length).toBe(5);                                  // 30.11. to 3.1.
    expect(c.every((w) => w.length === 7)).toBe(true);
    expect(c[0][0]).toMatchObject({ date: '2026-11-30', inMonth: false });
    const flat = c.flat();
    expect(flat.find((d) => d.date === '2026-12-07')!.days).toEqual(['Beine']);
    expect(flat.find((d) => d.date === '2026-12-14')!.deload).toBe(true);
    expect(flat.find((d) => d.date === '2026-12-08')!.days).toEqual(['Push']);
    expect(flat.find((d) => d.date === '2026-12-24')!.planned).toEqual(['Pull']);   // a Thursday ahead
    expect(flat.find((d) => d.date === today)!.today).toBe(true);
  });
  it('volume per day: last 2 trainings against 2 trainings 6 weeks before, deload left out', () => {
    const log = [...week('2026-10-26', 100), ...week('2026-11-02', 100),
      ...week('2026-12-08', 110), ...week('2026-12-15', 110).map((r) => r)];
    const v = dayVolumes(make(log), today);
    const beine = v.find((x) => x.day === 'Beine')!;
    expect(beine.before).toBe(1200);
    expect(beine.now).toBe(1320);
    expect(beine.change).toBeCloseTo(10, 5);
  });
  it('latest records newest first, lifetime sums', () => {
    const log = [...week('2026-12-01', 100), ...week('2026-12-08', 105), ...week('2026-12-15', 110)];
    const data = make(log);
    const stats = statsOf(data);
    const r = latestRecords(stats, 4);
    expect(r[0].date >= r[1].date).toBe(true);
    expect(r.find((x) => x.name === 'Kniebeuge')?.text).toBe('110 × 6');
    const l = lifetime(data, stats, today);
    expect(l.trainings).toBe(9);
    expect(l.yearTrainings).toBe(9);
    expect(l.reps).toBe(3 * (6 + 6 + 6 + 6 + 8 + 10));
  });
});
