// Strong CSV export → rows for the tracker's log (requirements: claude/feature-liste.md, "Importer").
// The file is only read in the browser. Rules as in template/STRONG-IMPORT.md: no warm-up and drop sets,
// no cardio and time exercises, no assisted pull-ups, no obvious typos.
import settings from '../appsettings.json';
import { normalize } from '../analysis/search';
import type { AnalysisData } from '../analysis/analysis';

export const IMPORT_DAY = 'Strong-Import';     // column "Tag" of the imported rows; needs no day sheet
export const IMPORT_NOTE = 'Import Strong';    // column "Notiz"
const MAX_REPS = 100;                          // more is a typo (e.g. 855 reps)
const MAX_KG = 500;
const ACTIVE_DAYS = 90;                        // exercises done in the last 90 days are created as active

export type SkipReason = 'warmUp' | 'drop' | 'cardio' | 'assisted' | 'typo';
export const SKIP_LABELS: Record<SkipReason, string> = {
  warmUp: 'Aufwärmsätze', drop: 'Drop-Sätze', cardio: 'Cardio und Zeitübungen', assisted: 'Assistierte Übungen', typo: 'Tippfehler',
};

export interface StrongSet { date: string; exercise: string; kg: number; reps: number }
export interface StrongFile { sets: StrongSet[]; skipped: Record<SkipReason, number>; rows: number }

/** Entry of the dictionary in appsettings.json, section "strongImport". */
export interface DictEntry { name: string; group: string; type: string; reps: [number, number]; step: number; weight: string }
export interface Dictionary { skip: string[]; exercises: Record<string, DictEntry> }
export const DICTIONARY = settings.strongImport as unknown as Dictionary;   // checked by a unit test

/** Splits CSV text into rows of fields; quotes may contain the separator, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const separator = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

// column names of the German and the English Strong export
const COLUMNS = {
  date: ['Datum', 'Date'],
  exercise: ['Name der Übung', 'Exercise Name'],
  order: ['Reihenfolge festlegen', 'Set Order'],
  kg: ['Gewicht', 'Weight'],
  reps: ['Wiederh.', 'Reps'],
  distance: ['Entfernung', 'Distance'],
  seconds: ['Sekunden', 'Seconds'],
  unit: ['Gewichtseinheit', 'Weight Unit'],
};

const number = (text: string | undefined) => {
  const n = Number(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** Reads a Strong export. Throws a German message if the file is not one. */
export function readStrong(text: string): StrongFile {
  const [header, ...lines] = parseCsv(text);
  const find = (names: string[]) => (header ?? []).findIndex((h) => names.includes(h.trim()));
  const col = Object.fromEntries(Object.entries(COLUMNS).map(([key, names]) => [key, find(names)])) as Record<keyof typeof COLUMNS, number>;
  if (col.date < 0 || col.exercise < 0 || col.kg < 0 || col.reps < 0) {
    throw new Error('Das ist kein Strong-Export: Es fehlen die Spalten Datum, Übung, Gewicht oder Wiederholungen.');
  }
  const skip = new Set(DICTIONARY.skip.map((n) => n.trim().toLowerCase()));
  const skipped: Record<SkipReason, number> = { warmUp: 0, drop: 0, cardio: 0, assisted: 0, typo: 0 };
  const sets: StrongSet[] = [];
  for (const line of lines) {
    const date = (line[col.date] ?? '').trim().slice(0, 10);
    const exercise = (line[col.exercise] ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !exercise) { skipped.typo++; continue; }
    const order = col.order < 0 ? '' : (line[col.order] ?? '').trim().toUpperCase();
    if (order === 'W') { skipped.warmUp++; continue; }
    if (order === 'D') { skipped.drop++; continue; }
    if (/assist/i.test(exercise)) { skipped.assisted++; continue; }
    const reps = number(line[col.reps]);
    const seconds = col.seconds < 0 ? 0 : number(line[col.seconds]);
    const distance = col.distance < 0 ? 0 : number(line[col.distance]);
    if (skip.has(exercise.toLowerCase()) || reps <= 0 || seconds > 0 || distance > 0) { skipped.cardio++; continue; }
    let kg = number(line[col.kg]);
    if (col.unit >= 0 && /lb/i.test(line[col.unit] ?? '')) kg = Math.round((kg * 0.45359237) / 0.25) * 0.25;   // pounds → kg
    if (reps > MAX_REPS || Math.floor(reps) !== reps || kg < 0 || kg > MAX_KG) { skipped.typo++; continue; }
    sets.push({ date, exercise, kg, reps });
  }
  return { sets, skipped, rows: lines.length };
}

export interface PlannedExercise {
  key: string;            // existing exercise ID, or "neu:<name>" for one the import creates
  strongNames: string[];
  name: string;
  isNew: boolean;
  fromDictionary: boolean;
  muscleGroup: string;
  type: string;
  repsMin: number;
  repsMax: number;
  increment: number;
  weightType: string;
  active: boolean;
  sets: number;
}
export interface PlannedSet { exercise: string; set: number; kg: number; reps: number }
export interface PlannedTraining { date: string; sets: PlannedSet[] }
export interface ImportPlan {
  trainings: PlannedTraining[];      // only dates that are not in the sheet yet, oldest first
  skippedDates: string[];            // dates already in the sheet: the sheet wins
  exercises: PlannedExercise[];      // every exercise of the new trainings, new ones first
  newSets: number;
}

const DEFAULT = { group: '', type: 'Isolation', reps: [8, 12] as [number, number], step: 2.5, weight: 'Gesamt' };
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

/**
 * What the import would do with the sheet's data: trainings on dates the sheet has are left out,
 * Strong exercises are matched automatically (dictionary, then same name), the others are created.
 */
export function planImport(file: StrongFile, data: AnalysisData, today: string, dictionary: Dictionary = DICTIONARY): ImportPlan {
  const sheetDates = new Set(data.log.map((r) => r[0]));
  const byName = new Map(data.exercises.map((e) => [normalize(e.name), e]));
  const groups = new Set(data.muscleGroups.map((g) => g.name));
  const exercises = new Map<string, PlannedExercise>();
  const lastUsed = new Map<string, string>();

  const exerciseFor = (strongName: string): PlannedExercise => {
    const entry = dictionary.exercises[strongName];
    const name = entry?.name ?? strongName;
    const existing = byName.get(normalize(name)) ?? byName.get(normalize(strongName));
    const key = existing ? existing.id : `neu:${normalize(name)}`;
    let planned = exercises.get(key);
    if (!planned) {
      const d = entry ?? DEFAULT;
      planned = existing
        ? { key, strongNames: [], name: existing.name, isNew: false, fromDictionary: !!entry, muscleGroup: existing.muscleGroup, type: existing.type,
          repsMin: existing.repsMin, repsMax: existing.repsMax, increment: existing.increment, weightType: existing.weightType, active: existing.active, sets: 0 }
        : { key, strongNames: [], name, isNew: true, fromDictionary: !!entry, muscleGroup: groups.has(d.group) ? d.group : '', type: d.type,
          repsMin: d.reps[0], repsMax: d.reps[1], increment: d.step, weightType: d.weight, active: false, sets: 0 };
      exercises.set(key, planned);
    }
    if (!planned.strongNames.includes(strongName)) planned.strongNames.push(strongName);
    return planned;
  };

  const trainings = new Map<string, PlannedTraining>();
  const skippedDates = new Set<string>();
  for (const s of file.sets) {
    if (sheetDates.has(s.date)) { skippedDates.add(s.date); continue; }
    const ex = exerciseFor(s.exercise);
    let training = trainings.get(s.date);
    if (!training) { training = { date: s.date, sets: [] }; trainings.set(s.date, training); }
    // set numbers per exercise and day; two Strong workouts on one day continue the count
    const set = training.sets.filter((x) => x.exercise === ex.key).length + 1;
    training.sets.push({ exercise: ex.key, set, kg: s.kg, reps: s.reps });
    ex.sets++;
    if ((lastUsed.get(ex.key) ?? '') < s.date) lastUsed.set(ex.key, s.date);
  }
  const since = addDays(today, -ACTIVE_DAYS);
  for (const ex of exercises.values()) if (ex.isNew) ex.active = (lastUsed.get(ex.key) ?? '') >= since;

  const list = [...exercises.values()].sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.sets - a.sets || a.name.localeCompare(b.name, 'de'));
  const sorted = [...trainings.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { trainings: sorted, skippedDates: [...skippedDates].sort(), exercises: list, newSets: sorted.reduce((n, t) => n + t.sets.length, 0) };
}

// ----- CSV export (to paste into the sheet by hand) -----

const LOG_HEADER = ['Datum', 'Tag', 'Übungs-ID', 'Übung', 'Muskelgruppe', 'Satz', 'kg', 'Wdh', 'Versagen', 'Deload', 'Gespeichert am', 'Notiz', '1RM-Test', 'Eingeschränkt', 'Drop'];
const EXERCISE_HEADER = ['ID', 'Übung', 'Muskelgruppe', 'Typ', 'Wdh-Min', 'Wdh-Max', 'Gewichtssprung (kg)', 'Gewichtsart', 'Aktiv', 'Gerätenotiz', 'Stangengewicht kg'];

// German sheet: semicolon, decimal comma, dates as dd.MM.yyyy
const cell = (v: string | number) => {
  const text = typeof v === 'number' ? String(v).replace('.', ',') : v;
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const germanDate = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
const csv = (rows: (string | number)[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;

/** IDs the new exercises would get: after the highest E number in the sheet, in list order. */
export function provisionalIds(plan: ImportPlan, data: AnalysisData): Map<string, string> {
  let highest = 0;
  for (const e of data.exercises) { const m = /^E(\d+)$/.exec(e.id); if (m) highest = Math.max(highest, Number(m[1])); }
  const ids = new Map<string, string>();
  for (const ex of plan.exercises) ids.set(ex.key, ex.isNew ? `E${String(++highest).padStart(2, '0')}` : ex.key);
  return ids;
}

/** Log rows of the new trainings, ready to paste below the last row of sheet "Log". */
export function logCsv(plan: ImportPlan, data: AnalysisData): string {
  const ids = provisionalIds(plan, data);
  const byKey = new Map(plan.exercises.map((e) => [e.key, e]));
  const rows: (string | number)[][] = [LOG_HEADER];
  for (const t of plan.trainings) {
    for (const s of t.sets) {
      const ex = byKey.get(s.exercise)!;
      rows.push([germanDate(t.date), IMPORT_DAY, ids.get(s.exercise)!, ex.name, ex.muscleGroup, s.set, s.kg, s.reps, '', '', '', IMPORT_NOTE, '', '', '']);
    }
  }
  return csv(rows);
}

/** The exercises the import creates, ready to paste below the last row of sheet "Übungen". */
export function exercisesCsv(plan: ImportPlan, data: AnalysisData): string {
  const ids = provisionalIds(plan, data);
  const rows: (string | number)[][] = [EXERCISE_HEADER];
  for (const ex of plan.exercises.filter((e) => e.isNew)) {
    rows.push([ids.get(ex.key)!, ex.name, ex.muscleGroup, ex.type, ex.repsMin, ex.repsMax, ex.increment, ex.weightType, ex.active ? 'ja' : 'nein', '', '']);
  }
  return csv(rows);
}
