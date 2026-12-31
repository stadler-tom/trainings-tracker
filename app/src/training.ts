// Training calculations (requirements spec "Trainings-App" sections 4.4–4.8).
// Pure functions without side effects so they can be unit tested.
// Progression rules: requirements spec "Trainings-Tracker" section 9.

import type { Day, Exercise, ExerciseHistory } from './api';
import { weekdayOf } from './format';

const DECREASE_TOLERANCE = 2;      // rule 3 only if set 1 is more than this below reps min
const WARM_UP = [                  // share of today's weight × reps
  { share: 0.5, reps: 8 },
  { share: 0.7, reps: 4 },
  { share: 0.85, reps: 2 },
];
const EPSILON = 1e-9;
const DELOAD_WEIGHT = 0.9;         // deload: weight −10 %
const DELOAD_VOLUME = { target: 0.45, min: 0.4, max: 0.5 };   // deload: share of the last session's volume

export type TargetKind = 'new' | 'up' | 'same' | 'down' | 'warmUp' | 'deload';

export interface Target {
  kind: TargetKind;
  kg: number | null;               // weight to prefill, null = nothing known yet
  reps: number | null;             // reps goal for set 1 (shown as placeholder)
  sets: number | null;             // only for deload: number of sets
  text: string;                    // German display text, e.g. "↑ 42,5 kg · 6+"
}

/** Estimated one-rep max (Epley). */
export function e1rm(kg: number, reps: number): number {
  return kg * (1 + reps / 30);
}

/** 26.25 -> "26,25", 40 -> "40" */
export function formatNumber(value: number): string {
  return String(Math.round(value * 1000) / 1000).replace('.', ',');
}

/** Rounds down to a multiple of step (with a small tolerance for floating point). */
function floorTo(value: number, step: number): number {
  return Math.floor(value / step + EPSILON) * step;
}

/**
 * Target for today, derived from the last regular session (rules 1–4 plus special cases).
 * The rules look at the best set (most reps), not only at set 1: a later set at the maximum
 * proves the weight just as well (since app 1.9.1).
 */
export function targetToday(exercise: Exercise, history: ExerciseHistory | undefined, isDeload: boolean,
  bodyWeight: number | null = null): Target {
  const { repsMin, repsMax, increment } = exercise;
  const last = history?.lastSession;
  if (!last || last.sets.length === 0) {
    return { kind: 'new', kg: null, reps: repsMin || null, sets: null, text: `neu · ${repsMin}–${repsMax} Wdh` };
  }
  const sets = [...last.sets].sort((a, b) => a.set - b.set);
  const kg = sets[0].kg;
  const reps = sets.map((s) => s.reps);
  const bestSet = Math.max(...reps);

  if (isDeload && exercise.type !== 'Aufwärmen') {
    const plan = deloadPlan(exercise, history, false, bodyWeight) as DeloadPlan;
    return { kind: 'deload', kg: plan.kgs[0], reps: plan.reps, sets: plan.sets,
      text: `Deload ${formatNumber(plan.kgs[0])} kg · ${plan.sets} × ${plan.reps}` };
  }
  if (exercise.type === 'Aufwärmen') {
    return { kind: 'warmUp', kg, reps: bestSet, sets: null, text: '' };
  }
  if (bestSet >= repsMax && Math.min(...reps) >= repsMin) {                               // rule 2
    const next = kg + increment;
    return { kind: 'up', kg: next, reps: repsMin, sets: null, text: `↑ ${formatNumber(next)} kg · ${repsMin}+` };
  }
  const zeroAddedWeight = exercise.weightType === 'Zusatzgewicht' && kg === 0;
  if (bestSet < repsMin - DECREASE_TOLERANCE && increment > 0 && !zeroAddedWeight) {     // rule 3
    const best = Math.max(...reps.map((r) => e1rm(kg, r)));
    const lower = Math.max(increment, floorTo(best / (1 + repsMin / 30), increment));
    return { kind: 'down', kg: lower, reps: repsMin, sets: null, text: `↓ ${formatNumber(lower)} kg · ${repsMin}+` };
  }
  const goal = Math.min(bestSet + 1, repsMax);                                            // rule 4
  return { kind: 'same', kg, reps: goal, sets: null, text: `= ${formatNumber(kg)} kg · ${goal}+` };
}

export interface DeloadPlan {
  sets: number;                    // half the sets of the last session, rounded up
  kgs: number[];                   // weight per set: −10 %, on the exercise's step
  reps: number;                    // same reps for all sets, so the volume is about 45 % of the last session
}

/** Deload weight: −10 % on the exercise's step, at least one step lighter; 0 kg stays 0 kg. */
export function deloadKg(kg: number, step: number): number {
  if (!(kg > 0)) return kg;
  if (!(step > 0)) return Math.round(kg * DELOAD_WEIGHT * 4) / 4;
  const rounded = Math.round(kg * DELOAD_WEIGHT / step + EPSILON) * step;
  return Math.max(0, Math.min(rounded, kg - step));
}

/**
 * Deload for one exercise from its last regular session: half the sets (rounded up), the weight −10 %
 * and one rep count for all sets, chosen so the volume (weight × reps) lands at 40–50 % of the last
 * session. Added weight counts with the body weight; without any weight the reps are the volume.
 * One weight for all sets (set 1 of last time), or per set the weight of the same set last time.
 * Null without a last session.
 */
export function deloadPlan(exercise: Exercise, history: ExerciseHistory | undefined, perSet: boolean,
  bodyWeight: number | null = null): DeloadPlan | null {
  const last = history?.lastSession;
  if (!last || last.sets.length === 0) return null;
  const sets = [...last.sets].sort((a, b) => a.set - b.set);
  const count = Math.ceil(sets.length / 2);
  const kgs = Array.from({ length: count }, (_, i) => deloadKg(perSet ? sets[i].kg : sets[0].kg, exercise.increment));
  const added = exercise.weightType === 'Zusatzgewicht' && bodyWeight != null && bodyWeight > 0 ? bodyWeight : 0;
  let load = (kg: number) => kg + added;
  if (sets.every((s) => load(s.kg) <= 0)) load = () => 1;                // body weight only: count reps
  const before = sets.reduce((sum, s) => sum + load(s.kg) * s.reps, 0);
  const perRep = kgs.reduce((sum, kg) => sum + load(kg), 0);
  let reps = Math.max(1, Math.round(before * DELOAD_VOLUME.target / perRep));
  if (reps > 1 && reps * perRep > before * DELOAD_VOLUME.max) reps--;
  else if (reps * perRep < before * DELOAD_VOLUME.min) reps++;
  return { sets: count, kgs, reps };
}

export interface SetTarget {
  kg: number | null;               // weight to prefill for this set
  reps: number | null;             // reps goal (placeholder)
  up: boolean;                     // weight raised against the same set last time
}

/**
 * Mode "Gewicht pro Satz" (requirements spec "PC-Auswertung", weight per set): double progression per set.
 * Every set is compared only with the same set of the last regular session; if it reached reps max,
 * its weight goes up by the increment, otherwise it stays and the goal is one rep more.
 * A set the last session did not have takes the values of its last set.
 */
export function targetPerSet(exercise: Exercise, history: ExerciseHistory | undefined, setCount: number, isDeload: boolean,
  bodyWeight: number | null = null): SetTarget[] {
  const last = history?.lastSession;
  const sets = last ? [...last.sets].sort((a, b) => a.set - b.set) : [];
  const deload = isDeload && exercise.type !== 'Aufwärmen' ? deloadPlan(exercise, history, true, bodyWeight) : null;
  return Array.from({ length: setCount }, (_, i) => {
    if (deload) return { kg: deload.kgs[Math.min(i, deload.kgs.length - 1)], reps: deload.reps, up: false };
    const source = sets[Math.min(i, sets.length - 1)];
    if (!source) return { kg: exercise.weightType === 'Zusatzgewicht' ? 0 : null, reps: exercise.repsMin || null, up: false };
    const raise = exercise.type !== 'Aufwärmen' && exercise.increment > 0 && source.reps >= exercise.repsMax;
    if (raise) return { kg: source.kg + exercise.increment, reps: exercise.repsMin, up: true };
    return { kg: source.kg, reps: Math.min(source.reps + 1, exercise.repsMax), up: false };
  });
}

/** "↑ Satz 1: 82,5 kg · Satz 2–3: 80 kg" – sets with the same weight in a row are grouped. */
export function perSetText(targets: SetTarget[]): string {
  if (!targets.length || targets.every((t) => t.kg === null)) return '';
  const parts: string[] = [];
  for (let i = 0; i < targets.length;) {
    let j = i;
    while (j + 1 < targets.length && targets[j + 1].kg === targets[i].kg) j++;
    const label = i === j ? `Satz ${i + 1}` : `Satz ${i + 1}–${j + 1}`;
    parts.push(`${label}: ${targets[i].kg === null ? '–' : `${formatNumber(targets[i].kg as number)} kg`}`);
    i = j + 1;
  }
  return (targets.some((t) => t.up) ? '↑ ' : '') + parts.join(' · ');
}

/** "zuletzt 40 × 8/8/8" (or "80/77,5 × 8/8" with different weights), null without a regular session. */
export function lastText(history: ExerciseHistory | undefined): string | null {
  const last = history?.lastSession;
  if (!last || last.sets.length === 0) return null;
  const sets = [...last.sets].sort((a, b) => a.set - b.set);
  const weights = sets.every((s) => s.kg === sets[0].kg) ? formatNumber(sets[0].kg) : sets.map((s) => formatNumber(s.kg)).join('/');
  return `zuletzt ${weights} × ${sets.map((s) => s.reps).join('/')}`;
}

export interface RecordResult {
  isRecord: boolean;
  kind: 'weight' | 'test' | null;  // new weight with the minimum reps, or a new best 1RM test; both show the record picture
  title: string;                   // first line, e.g. "Neuer Rekord:"
  detail: string;                  // second line, e.g. "85 kg × 6 (+2,5 kg)"
  e1rm?: string;                   // third line, e.g. "e1RM 102 kg"; not for 1RM tests and added weight without a body weight
}

/**
 * Checks one entered set against all earlier regular sets (section 4.5): a record is a new heaviest
 * weight done with at least the minimum reps of the exercise. More reps at the same weight are no record.
 * No record in deload sessions and as long as the minimum reps were never reached before (baseline).
 * Exercises with added weight (pull-ups) compare the added weight.
 */
export function checkRecord(exercise: Exercise, history: ExerciseHistory | undefined, kg: number, reps: number, isDeload: boolean,
  bodyWeight: number | null = null): RecordResult {
  const none: RecordResult = { isRecord: false, kind: null, title: '', detail: '' };
  const best = history?.bestKgAtMin ?? null;
  if (isDeload || best === null || !(kg >= 0)) return none;
  if (!(reps >= Math.max(exercise.repsMin, 1))) return none;
  if (!(kg > best + EPSILON)) return none;
  const load = exercise.weightType === 'Zusatzgewicht' ? `Körpergewicht + ${formatNumber(kg)} kg` : `${formatNumber(kg)} kg`;
  // added weight (pull-ups): the e1RM includes the body weight, unknown without a weighing
  const added = exercise.weightType === 'Zusatzgewicht';
  const estimate = added ? (bodyWeight ? e1rm(kg + bodyWeight, reps) : null) : e1rm(kg, reps);
  return {
    isRecord: true,
    kind: 'weight',
    e1rm: estimate === null ? undefined : `e1RM ${formatNumber(Math.round(estimate * 10) / 10)} kg`,
    title: 'Neuer Rekord:',
    detail: `${load} × ${reps} (+${formatNumber(Math.round((kg - best) * 100) / 100)} kg)`,
  };
}

/**
 * A 1RM test is a record if it beats every earlier test of the exercise; the first test counts too
 * (requirements spec "PC-Auswertung", 1RM-Test). Tests never count against e1RM records.
 */
export function checkTestRecord(history: ExerciseHistory | undefined, kg: number): RecordResult {
  const none: RecordResult = { isRecord: false, kind: null, title: '', detail: '' };
  if (!(kg > 0)) return none;
  const best = history?.bestTest?.kg ?? null;
  if (best === null) return { isRecord: true, kind: 'test', title: 'Neues 1RM:', detail: `${formatNumber(kg)} kg (erster Test)` };
  if (kg > best + EPSILON) {
    return { isRecord: true, kind: 'test', title: 'Neues 1RM:', detail: `${formatNumber(kg)} kg (+${formatNumber(Math.round((kg - best) * 100) / 100)} kg)` };
  }
  return none;
}

export interface PlateLoad {
  perSide: number[];               // plates on one side, largest first
  loadedTotal: number;             // bar + both sides
  missing: number;                 // > 0 if the weight cannot be loaded exactly
}

/** Plates per side for a total weight on a bar (section 4.7): as few and as large plates as possible. */
export function platesPerSide(total: number, bar: number, plates: number[]): PlateLoad {
  const sorted = [...plates].filter((p) => p > 0).sort((a, b) => b - a);
  let rest = Math.max(0, (total - bar) / 2);
  const perSide: number[] = [];
  for (const plate of sorted) {
    while (rest + EPSILON >= plate) {
      perSide.push(plate);
      rest -= plate;
    }
  }
  const loadedTotal = bar + 2 * perSide.reduce((sum, p) => sum + p, 0);
  return { perSide, loadedTotal, missing: Math.round((total - loadedTotal) * 1000) / 1000 };
}

export interface WarmUpSet {
  kg: number;
  reps: number;
}

/** Warm-up suggestion for compound lifts (section 4.8); empty without a target weight. */
export function warmUpSets(exercise: Exercise, targetKg: number | null): WarmUpSet[] {
  if (exercise.type !== 'Grundübung' || !targetKg || targetKg <= 0) return [];
  const step = exercise.increment > 0 ? exercise.increment : 0.5;
  const bar = exercise.barWeight ?? 0;
  return WARM_UP.map(({ share, reps }) => ({ kg: Math.max(bar, floorTo(targetKg * share, step)), reps }));
}

/** One −/+ step; never below 0, no rounding to a grid (section 4.2). */
export function stepValue(value: number | null, step: number, direction: 1 | -1): number {
  const next = (value ?? 0) + direction * step;
  return Math.max(0, Math.round(next * 1000) / 1000);
}

/**
 * The weekday a training day is usually done on: the most frequent weekday of its
 * recent trainings (newest first). On a tie the older weekday stays, so one moved
 * training does not move the hint. null without trainings.
 * Older web APIs only send lastDate, then that one date decides.
 */
export function usualWeekday(day: Day): number | null {
  const dates = day.recentDates ?? (day.lastDate ? [day.lastDate] : []);
  const counts = new Map<number, number>();
  for (const date of dates) {
    const weekday = weekdayOf(date);
    counts.set(weekday, (counts.get(weekday) ?? 0) + 1);
  }
  let best: number | null = null;
  for (const date of [...dates].reverse()) {  // oldest first, so a tie keeps the older weekday
    const weekday = weekdayOf(date);
    if (best === null || counts.get(weekday)! > counts.get(best)!) best = weekday;
  }
  return best;
}

const WEEKDAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];   // ISO order, Monday = 1

/**
 * Names of the days trained on the weekday of the given date: the weekdays chosen in the day sheet
 * (API 1.8.0+); a day without a chosen weekday falls back to the usual weekday from the log.
 */
export function daysForToday(days: Day[], today = new Date()): string[] {
  const iso = ((today.getDay() + 6) % 7) + 1;
  return days.filter((day) => (day.weekdays?.length ? day.weekdays.includes(iso) : usualWeekday(day) === today.getDay()))
    .map((day) => day.name);
}

/** "Push (Mo, Mi)" – the weekdays chosen in the day sheet; just the name without any. */
export function dayLabel(day: Day): string {
  const names = (day.weekdays ?? []).filter((n) => n >= 1 && n <= 7).map((n) => WEEKDAY_SHORT[n - 1]);
  return names.length ? `${day.name} (${names.join(', ')})` : day.name;
}

/**
 * Days in week order: by their earliest weekday from the day sheet (Monday first).
 * Days without a weekday come last; equal days keep the order of the sheet tabs.
 */
export function sortDaysByWeekday(days: Day[]): Day[] {
  const first = (day: Day) => Math.min(8, ...(day.weekdays ?? []).filter((n) => n >= 1 && n <= 7));
  return [...days].sort((a, b) => first(a) - first(b));
}

/** Names of the days with a training saved for the given date (the newest log entry is today). */
export function daysDoneToday(days: Day[], todayIso: string): string[] {
  return days.filter((day) => day.lastDate === todayIso).map((day) => day.name);
}
