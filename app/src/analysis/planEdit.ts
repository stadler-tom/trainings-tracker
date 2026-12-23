// Checks and helpers for editing the plan in the analysis (day dialog and exercise form).
import { isOlderVersion, type Exercise, type ExerciseInput } from '../api';

/** Sheets the script uses itself; a training day cannot take one of these names. */
const SYSTEM_SHEETS = ['Übungen', 'Log', 'Körper', 'Hilfe', '_lists', 'Einstellungen', 'Muskelgruppen'];
export const SETS_MIN = 1;
export const SETS_MAX = 5;
export const NEW_SLOT_SETS = 3;
export const SLOTS_MAX = 15;          // rows of a day sheet
export const WEEKDAYS_MAX = 2;        // weekday fields of a day sheet
export const GROUP_SETS_MAX = 60;

/** Saving from the analysis needs script 1.12.0; the text to show when the sheet runs an older one, else ''. */
export const PLAN_API_VERSION = '1.12.0';
export function scriptTooOld(apiVersion: string): string {
  return isOlderVersion(apiVersion || '0.0.0', PLAN_API_VERSION)
    ? `Speichern braucht Script ${PLAN_API_VERSION} im Sheet (jetzt ${apiVersion || 'älter'}). Bitte das Script aktualisieren, siehe UPDATE.md.`
    : '';
}

/** Error text for a day name, or '' when it is fine. ownName: the day being edited keeps its name. */
export function dayNameError(name: string, existing: string[], ownName?: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Der Tag braucht einen Namen.';
  if (trimmed.length > 50) return 'Höchstens 50 Zeichen.';
  if (/[:\\/?*[\]]/.test(trimmed)) return 'Diese Zeichen gehen in Reiternamen nicht: : \\ / ? * [ ]';
  const lower = trimmed.toLowerCase();
  if (SYSTEM_SHEETS.some((s) => s.toLowerCase() === lower)) return `„${trimmed}“ ist ein festes Blatt im Sheet.`;
  if (existing.some((n) => n.toLowerCase() === lower && n !== ownName)) return `Einen Tag „${trimmed}“ gibt es schon.`;
  return '';
}

export interface ExerciseForm {
  name: string;
  muscleGroup: string;
  type: string;
  weightType: string;
  repsMin: string;
  repsMax: string;
  increment: string;
  barWeight: string;
  note: string;
  active: boolean;
}

export const EXERCISE_TYPES = ['Grundübung', 'Isolation', 'Aufwärmen'];
export const WEIGHT_TYPES = ['Gesamt', 'pro Hand', 'pro Seite', 'Zusatzgewicht'];

const number = (text: string) => Number(text.trim().replace(',', '.'));
const show = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

export function formOf(exercise?: Exercise, firstGroup = ''): ExerciseForm {
  return {
    name: exercise?.name ?? '',
    muscleGroup: exercise?.muscleGroup ?? firstGroup,
    type: exercise?.type ?? 'Isolation',
    weightType: exercise?.weightType ?? 'Gesamt',
    repsMin: exercise ? String(exercise.repsMin) : '8',
    repsMax: exercise ? String(exercise.repsMax) : '12',
    increment: exercise ? show(exercise.increment) : '2,5',
    barWeight: show(exercise?.barWeight ?? null),
    note: exercise?.note ?? '',
    active: exercise?.active ?? true,
  };
}

/** Errors per field; empty object when the form can be saved. ownId: the exercise being edited. */
export function exerciseErrors(form: ExerciseForm, exercises: Exercise[], ownId?: string): Partial<Record<keyof ExerciseForm, string>> {
  const errors: Partial<Record<keyof ExerciseForm, string>> = {};
  const name = form.name.trim();
  if (!name) errors.name = 'Name fehlt.';
  else if (exercises.some((e) => e.id !== ownId && e.name.trim().toLowerCase() === name.toLowerCase())) errors.name = 'Diesen Namen gibt es schon.';
  if (!form.muscleGroup) errors.muscleGroup = 'Muskelgruppe wählen.';
  if (form.type !== 'Aufwärmen') {
    const min = number(form.repsMin), max = number(form.repsMax);
    if (!Number.isInteger(min) || min < 1 || min > 50) errors.repsMin = '1 bis 50.';
    if (!Number.isInteger(max) || max < 1 || max > 50) errors.repsMax = '1 bis 50.';
    else if (!errors.repsMin && max < min) errors.repsMax = 'Nicht kleiner als Min.';
  }
  const increment = number(form.increment);
  if (!(increment > 0 && increment <= 50)) errors.increment = 'Größer als 0, höchstens 50.';
  if (form.barWeight.trim()) {
    const bar = number(form.barWeight);
    if (!(bar >= 0 && bar <= 100)) errors.barWeight = '0 bis 100 oder leer.';
  }
  return errors;
}

export function sameForm(a: ExerciseForm, b: ExerciseForm): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// grouped by muscle group like the exercise list in the app: groups A–Z (no group → "Sonstige"), inside a group the sheet order
export function byMuscleGroup<T extends { muscleGroup: string }>(items: T[], ranked = false): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = item.muscleGroup || 'Sonstige';
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  // ranked (search results): the group with the best match first, else A–Z
  return ranked ? [...groups.entries()] : [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'de'));
}

/** The form as the web API wants it (numbers parsed, warm-up without reps). */
export function exerciseInput(form: ExerciseForm, id = ''): ExerciseInput {
  const warmUp = form.type === 'Aufwärmen';
  return {
    id,
    name: form.name.trim(),
    muscleGroup: form.muscleGroup,
    type: form.type,
    weightType: form.weightType,
    repsMin: warmUp ? null : number(form.repsMin),
    repsMax: warmUp ? null : number(form.repsMax),
    increment: number(form.increment),
    barWeight: form.barWeight.trim() ? number(form.barWeight) : null,
    note: form.note.trim(),
    active: form.active,
  };
}

export interface GroupRow { key: string; original: string; name: string; min: string; max: string }

/** Errors per muscle group row (by key): name missing or twice, targets not 0–60 or max below min. */
export function groupErrors(rows: GroupRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const target = (text: string) => (text.trim() === '' ? null : number(text));
  const ok = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n <= GROUP_SETS_MAX);
  rows.forEach((row) => {
    const name = row.name.trim();
    const min = target(row.min), max = target(row.max);
    if (!name) errors[row.key] = 'Name fehlt.';
    else if (name.length > 40) errors[row.key] = 'Höchstens 40 Zeichen.';
    else if (rows.some((other) => other.key !== row.key && other.name.trim().toLowerCase() === name.toLowerCase())) errors[row.key] = 'Gibt es doppelt.';
    else if (!ok(min) || !ok(max)) errors[row.key] = `Min und Max: ganze Zahl 0 bis ${GROUP_SETS_MAX} oder leer.`;
    else if (min !== null && max !== null && max < min) errors[row.key] = 'Max ist kleiner als Min.';
  });
  return errors;
}
export const groupTarget = (text: string): number | null => (text.trim() === '' ? null : number(text));

const MINUTES_PER_SET = 2.5;   // set plus rest, rough
const MINUTES_EXTRA = 10;      // warming up and changing equipment
/** Rough training time for a day, rounded up to the next quarter hour (a plan, not a stopwatch). */
export function planMinutes(sets: number): number {
  return Math.ceil((sets * MINUTES_PER_SET + MINUTES_EXTRA) / 15) * 15;
}
