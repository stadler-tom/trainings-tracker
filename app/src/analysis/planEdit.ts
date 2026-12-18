// Checks and helpers for editing the plan in the analysis (day dialog and exercise form).
import type { Exercise } from '../api';

/** Sheets the script uses itself; a training day cannot take one of these names. */
const SYSTEM_SHEETS = ['Übungen', 'Log', 'Körper', 'Hilfe', '_lists', 'Einstellungen', 'Muskelgruppen'];
export const SETS_MIN = 1;
export const SETS_MAX = 5;
export const NEW_SLOT_SETS = 3;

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
export function byMuscleGroup<T extends { muscleGroup: string }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = item.muscleGroup || 'Sonstige';
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'de'));
}
