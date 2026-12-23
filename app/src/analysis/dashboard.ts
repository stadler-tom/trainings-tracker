// Calculations of the dashboard (overview with "Alle"): pure functions on the analysis data, unit tested
// in dashboard.test.ts. Kept simple on purpose: each tile answers one question with plain sums and counts.

import { weekStart } from '../body';
import { addDays } from '../format';
import { e1rmAt, nextTraining, perSetCount, type AnalysisData, type ExerciseStats } from './analysis';
import { plannedStats, recomposition } from './recap';
import { FUN_UNITS } from '../summary';

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const BREAK_DAYS = 28;              // like the app: a break this long counts as a deload

/** Training dates with the day names trained on them (1RM tests included: they are trainings too). */
function trainings(data: AnalysisData): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const [date, day] of data.log) {
    if (!result.has(date)) result.set(date, new Set());
    result.get(date)!.add(day);
  }
  return result;
}

/** Trainings a week the plan asks for: one per chosen weekday, at least one per day sheet. */
export function plannedPerWeek(data: AnalysisData): number {
  return data.days.reduce((n, d) => n + Math.max(1, d.weekdays?.filter((w) => w >= 1 && w <= 7).length ?? 0), 0);
}

// ---------- this week ----------

export interface WeekSlot { label: string; day: string; done: boolean }

export interface WeekStatus {
  week: string;                    // Monday
  done: number;                    // trainings this week (dates)
  planned: number;
  slots: WeekSlot[];               // the plan's trainings of the week in weekday order, each ticked off by a training of its day
  missing: string[];               // days of the plan not trained yet this week
  streak: number;                  // full weeks in a row (this week counts once it is full)
  deload: string;                  // "Deload in 3 Wochen", "Deload fällig", "Deload-Woche läuft"
}

export function weekStatus(data: AnalysisData, today: string): WeekStatus {
  const week = weekStart(today);
  const all = trainings(data);
  const dates = [...all.keys()].filter((d) => d >= week && d <= today).sort();
  const trainedDays = dates.flatMap((d) => [...all.get(d)!]);
  const planned = plannedPerWeek(data);

  // slots: every chosen weekday of every day; a day without weekdays gets one slot at the end
  const raw = data.days.flatMap((d) => {
    const weekdays = (d.weekdays ?? []).filter((w) => w >= 1 && w <= 7);
    return weekdays.length ? weekdays.map((w) => ({ day: d.name, weekday: w })) : [{ day: d.name, weekday: 8 }];
  }).sort((a, b) => a.weekday - b.weekday);
  const left = new Map<string, number>();
  trainedDays.forEach((d) => left.set(d, (left.get(d) ?? 0) + 1));
  const slots = raw.map((s) => {
    const n = left.get(s.day) ?? 0;
    if (n > 0) left.set(s.day, n - 1);
    return { label: s.weekday <= 7 ? `${WEEKDAY_SHORT[s.weekday - 1]} ${s.day}` : s.day, day: s.day, done: n > 0 };
  });
  const missing = [...new Set(slots.filter((s) => !s.done).map((s) => s.day))];

  // streak: weeks with at least as many trainings as planned, counted back from the last full week
  const perWeek = new Map<string, number>();
  for (const d of all.keys()) perWeek.set(weekStart(d), (perWeek.get(weekStart(d)) ?? 0) + 1);
  let streak = 0;
  let w = (perWeek.get(week) ?? 0) >= planned && planned > 0 ? week : addDays(week, -7);
  while (planned > 0 && (perWeek.get(w) ?? 0) >= planned) { streak++; w = addDays(w, -7); }

  return { week, done: dates.length, planned, slots, missing, streak, deload: deloadText(data, today) };
}

/** Weeks until the next deload: counted from the last deload (or a break of 4+ weeks) as in the app. */
export function deloadText(data: AnalysisData, today: string): string {
  const all = trainings(data);
  const dates = [...all.keys()].filter((d) => d <= today).sort();
  if (!dates.length) return '';
  const deloadDates = new Set(data.log.filter((r) => r[7]).map((r) => r[0]));
  const last = dates[dates.length - 1];
  if (deloadDates.has(last) && daysBetween(last, today) < 7) return 'Deload-Woche läuft';
  if (daysBetween(last, today) >= BREAK_DAYS) return '';
  let start = dates[0];
  for (let i = 1; i < dates.length; i++) {
    if (deloadDates.has(dates[i - 1]) && !deloadDates.has(dates[i])) start = dates[i];
    if (daysBetween(dates[i - 1], dates[i]) >= BREAK_DAYS) start = dates[i];
  }
  const weeks = Math.floor(daysBetween(start, today) / 7);
  const leftWeeks = data.settings.deloadWeeks - weeks;
  return leftWeeks <= 0 ? 'Deload fällig' : leftWeeks === 1 ? 'Deload in 1 Woche' : `Deload in ${leftWeeks} Wochen`;
}

// ---------- next training ----------

export interface NextDay { day: string; weekday: string; ups: string[]; rest: number }

/** The next planned day not trained yet this week (from today on), else the first of next week. */
export function nextDay(data: AnalysisData, stats: Map<string, ExerciseStats>, today: string): NextDay | null {
  const status = weekStatus(data, today);
  const todayWd = (new Date(Date.parse(today)).getUTCDay() + 6) % 7 + 1;
  const open = data.days.flatMap((d) => (d.weekdays ?? []).filter((w) => w >= 1 && w <= 7).map((w) => ({ d, w })))
    .sort((a, b) => a.w - b.w);
  if (!open.length) return null;
  const pick = open.find((s) => s.w >= todayWd && status.missing.includes(s.d.name)) ?? open[0];
  const ids = [...new Set(pick.d.exerciseIds)];
  const ups: string[] = [];
  let rest = 0;
  for (const id of ids) {
    const s = stats.get(id);
    if (!s || s.exercise.type === 'Aufwärmen') continue;
    const next = nextTraining(s, perSetCount(data, s));
    if (/\(neu\)$/.test(next.kg) || s.status === 'jump') ups.push(`${s.exercise.name} ${next.kg.replace(' (neu)', '')}`);
    else rest++;
  }
  return { day: pick.d.name, weekday: WEEKDAY_SHORT[pick.w - 1], ups, rest };
}

// ---------- recomposition: strength sum and body weight over 12 weeks ----------

export const RECOMP_WEEKS = 12;

export interface RecompSeries {
  strength: { week: string; value: number }[];   // sum of the e1RM of the planned basic exercises at the end of each week
  weight: { week: string; value: number }[];     // weekly average of the weighings
  strengthChange: number | null;                 // percent, first to last week
  weightChange: number | null;                   // kg, first to last week
  light: 'green' | 'yellow' | 'red' | 'none';
  verdict: string;
}

/** Planned exercises of type "Grundübung" (the basis of the strength sum). */
export function basicExercises(data: AnalysisData, stats: Map<string, ExerciseStats>): ExerciseStats[] {
  return plannedStats(data, stats).filter((s) => s.exercise.type === 'Grundübung');
}

export function recompSeries(data: AnalysisData, stats: Map<string, ExerciseStats>, today: string): RecompSeries {
  const basics = basicExercises(data, stats);
  const first = weekStart(addDays(today, -7 * (RECOMP_WEEKS - 1)));
  const weeks = Array.from({ length: RECOMP_WEEKS }, (_, i) => addDays(first, 7 * i));
  // only exercises with a session before the first week, so the sum does not jump when one starts
  const counted = basics.filter((s) => s.regular.some((x) => x.date < first));
  const use = counted.length ? counted : basics.filter((s) => s.regular.length);
  const strength = weeks.map((w) => {
    const end = addDays(w, 6) < today ? addDays(w, 6) : today;
    const values = use.map((s) => (s.regular.some((x) => x.date <= end) ? e1rmAt(s, end) : null));
    return values.every((v) => v !== null) && values.length ? { week: w, value: values.reduce((a, b) => a + (b as number), 0) } : null;
  }).filter((p): p is { week: string; value: number } => p !== null);
  const weight = weeks.map((w) => {
    const list = data.body.filter((b) => b.weight !== null && b.date >= w && b.date <= addDays(w, 6) && b.date <= today).map((b) => b.weight as number);
    return list.length ? { week: w, value: list.reduce((a, b) => a + b, 0) / list.length } : null;
  }).filter((p): p is { week: string; value: number } => p !== null);
  const change = <T extends { value: number }>(list: T[]) => (list.length >= 2 ? list[list.length - 1].value - list[0].value : null);
  const sc = change(strength);
  const rc = recomposition(data, stats, today);
  return {
    strength, weight,
    strengthChange: sc === null ? null : (sc / strength[0].value) * 100,
    weightChange: change(weight),
    light: rc.light,
    verdict: rc.light === 'green' ? 'läuft ✓' : rc.light === 'none' ? 'zu wenig Daten' : rc.verdict,
  };
}

// ---------- key figures ----------

export const ADHERENCE_WEEKS = 12;

export interface AdherenceWeek { week: string; done: number; planned: number; missing: string[] }

/**
 * Trainings done against planned in the last 12 full weeks (from the first training on), each week capped at the plan,
 * with the weeks themselves (newest first) and the day sheets missing in each.
 */
export function adherence(data: AnalysisData, today: string): { done: number; planned: number; percent: number; weeks: AdherenceWeek[] } | null {
  const planned = plannedPerWeek(data);
  const all = trainings(data);
  const dates = [...all.keys()].sort();
  if (!planned || !dates.length) return null;
  const perDay = (name: string) => Math.max(1, data.days.find((d) => d.name === name)?.weekdays?.filter((w) => w >= 1 && w <= 7).length ?? 0);
  const thisWeek = weekStart(today);
  const firstWeek = weekStart(dates[0]);
  const weeks: AdherenceWeek[] = [];
  for (let i = 1; i <= ADHERENCE_WEEKS; i++) {
    const w = addDays(thisWeek, -7 * i);
    if (w < firstWeek) break;
    const inWeek = dates.filter((d) => d >= w && d <= addDays(w, 6));
    const trained = new Map<string, number>();
    inWeek.forEach((d) => all.get(d)!.forEach((n) => trained.set(n, (trained.get(n) ?? 0) + 1)));
    const missing = data.days.filter((d) => (trained.get(d.name) ?? 0) < perDay(d.name)).map((d) => d.name);
    weeks.push({ week: w, done: inWeek.length, planned, missing });
  }
  const done = weeks.reduce((n, w) => n + Math.min(w.done, w.planned), 0);
  const total = weeks.length * planned;
  return total ? { done, planned: total, percent: Math.round((100 * done) / total), weeks } : null;
}

export const STRENGTH_SUM_DAYS = 42;

/** Sum of the current e1RM of the planned basic exercises, and its change against 6 weeks ago in percent. */
export function strengthSum(data: AnalysisData, stats: Map<string, ExerciseStats>, today: string): { sum: number; change: number | null; count: number } | null {
  const list = basicExercises(data, stats).filter((s) => s.regular.length);
  if (!list.length) return null;
  const sum = list.reduce((a, s) => a + s.regular[s.regular.length - 1].e1rm, 0);
  const then = addDays(today, -STRENGTH_SUM_DAYS);
  const both = list.filter((s) => s.regular[0].date <= then);
  const nowBoth = both.reduce((a, s) => a + s.regular[s.regular.length - 1].e1rm, 0);
  const thenBoth = both.reduce((a, s) => a + (e1rmAt(s, then) ?? 0), 0);
  return { sum, count: list.length, change: both.length && thenBoth > 0 ? ((nowBoth - thenBoth) / thenBoth) * 100 : null };
}

// push and pull by the names of the muscle groups (the sheet has no such field); shoulders count as push
const PUSH = /brust|schulter|delta|trizeps|chest|shoulder|tricep/i;
const PULL = /rücken|ruecken|lat|bizeps|nacken|trapez|unterarm|back|bicep/i;
export const BALANCE_WEEKS = 4;

/** Working sets of push against pull muscle groups in the last 4 weeks (drop sets, tests and warm-ups left out). */
export function pushPull(data: AnalysisData, today: string): { push: number; pull: number; ratio: number | null; groups: { push: string[]; pull: string[] } } {
  const from = addDays(weekStart(today), -7 * BALANCE_WEEKS);
  const groupOf = new Map(data.exercises.filter((e) => e.type !== 'Aufwärmen').map((e) => [e.id, e.muscleGroup]));
  let push = 0;
  let pull = 0;
  for (const [date, , id, , , , , , test, , drop] of data.log) {
    if (date < from || date > today || test || (drop != null && drop > 0)) continue;
    const g = groupOf.get(id) ?? '';
    if (PULL.test(g)) pull++;
    else if (PUSH.test(g)) push++;
  }
  const names = data.muscleGroups.map((g) => g.name);
  return { push, pull, ratio: push && pull ? push / pull : null,
    groups: { push: names.filter((n) => PUSH.test(n) && !PULL.test(n)), pull: names.filter((n) => PULL.test(n)) } };
}

export interface GroupSets { group: string; sets: number; min: number | null; max: number | null; state: 'under' | 'in' | 'over' | 'none' }

/** Working sets per muscle group in a week (Monday) against the targets of sheet "Muskelgruppen". */
export function groupSets(data: AnalysisData, week: string, today: string): GroupSets[] {
  const groupOf = new Map(data.exercises.filter((e) => e.type !== 'Aufwärmen').map((e) => [e.id, e.muscleGroup]));
  const counts = new Map<string, number>();
  for (const [date, , id, , , , , , test, , drop] of data.log) {
    if (date < week || date > addDays(week, 6) || date > today || test || (drop != null && drop > 0)) continue;
    const g = groupOf.get(id);
    if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return data.muscleGroups.map((g) => {
    const sets = counts.get(g.name) ?? 0;
    const min = g.setsMin ?? null;
    const max = g.setsMax ?? null;
    const state = min === null && max === null ? 'none' : min !== null && sets < min ? 'under' : max !== null && sets > max ? 'over' : 'in';
    return { group: g.name, sets, min, max, state };
  });
}

/** Muscle groups within their target in the last full week. */
export function groupsInTarget(data: AnalysisData, today: string): { inTarget: number; total: number; under: string[] } {
  const list = groupSets(data, addDays(weekStart(today), -7), today).filter((g) => g.state !== 'none');
  return { inTarget: list.filter((g) => g.state === 'in').length, total: list.length, under: list.filter((g) => g.state === 'under').map((g) => g.group) };
}

// ---------- calendar ----------

export interface CalendarDay {
  date: string;
  day: number;                     // day of the month
  inMonth: boolean;                // false: a day of the month before or after, filling the first and last week
  deload: boolean;
  volume: number;
  days: string[];                  // day sheets trained on this date
  planned: string[];               // future days of the plan on this weekday (not trained yet)
  today: boolean;
  future: boolean;
}

/** A month (yyyy-MM) as weeks Monday to Sunday: trained days, deload and planned days. */
export function monthCalendar(data: AnalysisData, month: string, today: string): CalendarDay[][] {
  const volume = new Map<string, number>();
  const deload = new Set<string>();
  const names = new Map<string, Set<string>>();
  for (const [date, day, , , kg, reps, , isDeload, test] of data.log) {
    if (date > today) continue;
    if (!names.has(date)) names.set(date, new Set());
    names.get(date)!.add(day);
    if (isDeload) deload.add(date);
    if (!test) volume.set(date, (volume.get(date) ?? 0) + kg * reps);
  }
  const first = `${month}-01`;
  const next = addDays(`${month}-28`, 7).slice(0, 7);
  const last = addDays(`${next}-01`, -1);
  const start = weekStart(first);
  const end = addDays(weekStart(last), 6);
  const weeks: CalendarDay[][] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (weekStart(d) === d) weeks.push([]);
    const trained = names.has(d);
    const wd = (new Date(Date.parse(d)).getUTCDay() + 6) % 7 + 1;
    const planned = d >= today && !trained ? data.days.filter((x) => x.weekdays?.includes(wd)).map((x) => x.name) : [];
    weeks[weeks.length - 1].push({
      date: d, day: Number(d.slice(8)), inMonth: d.startsWith(month),
      deload: deload.has(d), volume: volume.get(d) ?? 0, days: [...(names.get(d) ?? [])], planned, today: d === today, future: d > today,
    });
  }
  return weeks;
}

/** First and last month with a training (yyyy-MM), for the month buttons. */
export function trainingMonths(data: AnalysisData, today: string): { first: string; last: string } {
  const dates = data.log.map((r) => r[0]).filter((d) => d <= today).sort();
  return { first: (dates[0] ?? today).slice(0, 7), last: today.slice(0, 7) };
}

// ---------- volume per training day against 6 weeks ago ----------

export const DAY_VOLUME_DAYS = 42;
const DAY_VOLUME_SESSIONS = 2;

export interface Session { date: string; volume: number }
export interface DayVolume { day: string; before: number; now: number; change: number; recent: Session[]; earlier: Session[] }

/**
 * Per day sheet: average volume of its last 2 regular trainings against the 2 trainings before the date
 * 6 weeks before the last one. Deload trainings and 1RM tests are left out on both sides.
 */
export function dayVolumes(data: AnalysisData, today: string): DayVolume[] {
  const perDay = new Map<string, Map<string, number>>();
  const deload = new Set(data.log.filter((r) => r[7]).map((r) => `${r[0]}|${r[1]}`));
  for (const [date, day, , , kg, reps, , , test] of data.log) {
    if (date > today || test || deload.has(`${date}|${day}`)) continue;
    if (!perDay.has(day)) perDay.set(day, new Map());
    const m = perDay.get(day)!;
    m.set(date, (m.get(date) ?? 0) + kg * reps);
  }
  const avg = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const result: DayVolume[] = [];
  for (const d of data.days) {
    const sessions = [...(perDay.get(d.name) ?? new Map()).entries()].sort(([a], [b]) => (a < b ? -1 : 1));
    if (sessions.length < 2) continue;
    const recent = sessions.slice(-DAY_VOLUME_SESSIONS);
    const cut = addDays(recent[recent.length - 1][0], -DAY_VOLUME_DAYS);
    const earlier = sessions.filter(([date]) => date <= cut).slice(-DAY_VOLUME_SESSIONS);
    if (!earlier.length) continue;
    const now = avg(recent.map(([, v]) => v));
    const before = avg(earlier.map(([, v]) => v));
    const list = (s: [string, number][]) => s.map(([date, volume]) => ({ date, volume })).reverse();
    result.push({ day: d.name, before, now, change: before > 0 ? ((now - before) / before) * 100 : 0, recent: list(recent), earlier: list(earlier) });
  }
  return result;
}

// ---------- records ----------

export interface RecordEntry { id: string; name: string; text: string; date: string }

/** The newest records (new best e1RM) over all exercises, newest first. */
export function latestRecords(stats: Map<string, ExerciseStats>, count = 4): RecordEntry[] {
  return [...stats.values()].flatMap((s) => s.regular.filter((x) => x.isRecord).map((x) => {
    // the set that made the record: the most reps among the sets with the session's top weight
    const top = Math.max(...x.kgs);
    const reps = Math.max(...x.reps.filter((_, i) => x.kgs[i] === top));
    return { id: s.exercise.id, name: s.exercise.name, text: `${top.toLocaleString('de-DE')} × ${reps}`, date: x.date };
  })).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name, 'de'))).slice(0, count);
}

// ---------- lifetime ----------

export interface Lifetime { trainings: number; tons: number; whales: number; reps: number; yearTrainings: number; yearRecords: number; year: string }

export function lifetime(data: AnalysisData, stats: Map<string, ExerciseStats>, today: string): Lifetime {
  const year = today.slice(0, 4);
  const dates = [...trainings(data).keys()].filter((d) => d <= today);
  let kg = 0;
  let reps = 0;
  for (const r of data.log) {
    if (r[0] > today || r[8]) continue;
    kg += r[4] * r[5];
    reps += r[5];
  }
  const whale = FUN_UNITS.find((u) => u.emoji === '🐋')?.kg ?? 150000;
  return {
    trainings: dates.length, tons: kg / 1000, whales: kg / whale, reps,
    yearTrainings: dates.filter((d) => d.startsWith(year)).length,
    yearRecords: [...stats.values()].reduce((n, s) => n + s.regular.filter((x) => x.isRecord && x.date.startsWith(year)).length, 0),
    year,
  };
}

export interface DaySummaryExercise {
  id: string;
  name: string;
  sets: { kg: number; reps: number }[];
  drops: { kg: number; reps: number }[];
  test: number | null;            // 1RM test: the lifted weight
  limited: string | null;         // "Eingeschränkt": the reason ('' without one)
  e1rm: number | null;            // best set of the session, like the exercise page
  record: boolean;                // new best e1RM (same rule as the analysis)
}
export interface DaySummary { day: string; deload: boolean; volume: number; records: number; exercises: DaySummaryExercise[] }

/**
 * The trainings of one date, like the summary in the app's history: exercises in the order they were saved,
 * their sets, drop sets, 1RM tests, "Eingeschränkt", records and the volume (without 1RM tests).
 */
export function daySummaries(data: AnalysisData, stats: Map<string, ExerciseStats>, date: string): DaySummary[] {
  const rows = data.log.filter((r) => r[0] === date);
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  const result: DaySummary[] = [];
  for (const day of [...new Set(rows.map((r) => r[1]))]) {
    const dayRows = rows.filter((r) => r[1] === day);
    const order = [...new Set(dayRows.map((r) => r[2]))];
    let volume = 0;
    const exercises = order.map((id): DaySummaryExercise => {
      const own = dayRows.filter((r) => r[2] === id);
      const test = own.find((r) => r[8]);
      const sets = own.filter((r) => !r[8] && r[10] == null).sort((a, b) => a[3] - b[3]).map((r) => ({ kg: r[4], reps: r[5] }));
      const drops = own.filter((r) => r[10] != null).sort((a, b) => (a[10] ?? 0) - (b[10] ?? 0)).map((r) => ({ kg: r[4], reps: r[5] }));
      for (const s of [...sets, ...drops]) volume += s.kg * s.reps;
      const session = stats.get(id)?.sessions.find((x) => x.date === date && x.day === day);
      const limited = own.find((r) => r[9] != null)?.[9] ?? null;
      return { id, name: names.get(id) ?? id, sets, drops, test: test ? test[4] : null, limited,
        e1rm: session && sets.length ? session.e1rm : null, record: Boolean(session?.isRecord) };
    });
    result.push({ day, deload: dayRows.some((r) => r[7]), volume, records: exercises.filter((e) => e.record).length, exercises });
  }
  return result;
}
