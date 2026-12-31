// The running (unsaved) training: kept in localStorage on every change so it
// survives iOS closing the app (requirements spec section 4.2), and turned into
// the saveTraining payload (section 4.3).

import type { SaveExercise, SavePayload, State } from './api';
import { deloadStatus } from './deload';
import { todayIso } from './format';

export { todayIso };      // kept here for existing imports
import { latestBodyWeight } from './body';
import { deloadPlan, formatNumber, targetPerSet, targetToday } from './training';

export const SET_COUNT = 4;          // default number of sets (day sheets from API 1.8.0 set 1–5 per exercise)
export const MAX_EXERCISES = 15;     // slots per day sheet
export const MAX_DROPS = 3;          // drop sets after the last set (API 1.10.0+)
export const DROP_FACTOR = 0.8;      // a new drop starts 20 % lighter than the weight before it

/** Sets per exercise in one training: the web API takes at most 5 (like the day sheet). */
export const MAX_SETS = 5;

export interface DraftItem {
  id: string;
  name: string;                      // copy, so the draft can be shown without a connection
  kg: string;                        // as typed, with decimal comma; the weight of all sets (and of a 1RM test)
  kgs?: string[];                    // mode "Gewicht pro Satz": one weight per set
  reps: string[];                    // one entry per set, '' = set not done; its length is the number of sets
  failure: boolean;
  test?: boolean;                    // 1RM test: one set with 1 rep, kept out of the progression
  limited?: boolean;                 // "Eingeschränkt": pain or stopped early, kept out of the progression
  reason?: string;                   // optional reason for "Eingeschränkt"
  superset?: boolean;                // forms a superset with the next exercise (API 1.10.0+)
  drops?: { kg: string; reps: string }[];   // drop sets after the last set, as typed (API 1.10.0+)
}

export interface Draft {
  clientId: string;
  day: string;
  date: string;                      // yyyy-MM-dd
  deload: boolean;
  deloadChosen?: boolean;            // true once the user ticked or unticked "Deload" by hand
  note: string;
  items: DraftItem[];
  touched: boolean;                  // false = nothing entered yet, not worth keeping
  perSet?: boolean;                  // mode "Gewicht pro Satz" when the training was started
  plan?: PlanSnapshot;               // the day sheet's exercises when the training was started
  planChanged?: boolean;             // an exercise was added, removed, moved or linked during the training
}

/** Exercises and supersets of a day sheet; the set counts are never changed from the app. */
export interface PlanSnapshot {
  ids: string[];
  supersets: string[];               // IDs linked with the next exercise
}

const DRAFT_KEY = 'tt.draft';

export function loadDraft(): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (!draft || !draft.day || !Array.isArray(draft.items)) return null;
    // drafts from before 1.8: one weight per exercise only
    for (const item of draft.items as DraftItem[]) item.kgs ??= item.reps.map(() => item.kg);
    return draft;
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // storage unavailable: the draft lives in memory only
  }
}

export function removeDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

function newClientId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}


/**
 * Empty input for one exercise with the given number of sets, weights prefilled with today's target:
 * one weight for all sets, or in mode "Gewicht pro Satz" one weight per set (double progression per set).
 * In a deload the exercise gets half the sets of its last session (warm-ups stay as planned).
 */
export function newItem(state: State, id: string, deload: boolean, setCount = SET_COUNT): DraftItem {
  const exercise = state.exercises.find((e) => e.id === id);
  const bodyWeight = latestBodyWeight(state.body);
  const plan = exercise && deload && exercise.type !== 'Aufwärmen'
    ? deloadPlan(exercise, state.history[id], state.perSetWeight === true, bodyWeight) : null;
  const sets = plan ? plan.sets : setCount;
  const target = exercise ? targetToday(exercise, state.history[id], deload, bodyWeight) : null;
  // added weight starts at 0 kg (body weight) until there is a last session
  const kg = target?.kg ?? (exercise?.weightType === 'Zusatzgewicht' ? 0 : null);
  const kgText = kg != null ? formatNumber(kg) : '';
  const perSet = exercise && state.perSetWeight ? targetPerSet(exercise, state.history[id], sets, deload, bodyWeight) : null;
  return {
    id,
    name: exercise?.name ?? id,
    kg: kgText,
    kgs: perSet ? perSet.map((t) => (t.kg != null ? formatNumber(t.kg) : '')) : Array(sets).fill(kgText),
    reps: Array(sets).fill(''),
    failure: false,
  };
}

/**
 * After "Deload" was switched (by hand or by a new date): exercises without any entered set get
 * their prefill again, with the deload sets and weights or the planned ones. Entered sets stay.
 */
export function refreshForDeload(draft: Draft, state: State): void {
  const slots = daySlots(state, draft.day);
  draft.items = draft.items.map((item) => {
    if (item.test || item.reps.some((r) => r.trim() !== '') || item.drops?.length) return item;
    const sets = slots.find((slot) => slot.id === item.id)?.sets ?? SET_COUNT;
    const fresh = newItem(state, item.id, draft.deload, sets);
    return { ...item, kg: fresh.kg, kgs: fresh.kgs, reps: fresh.reps };
  });
}

/** Exercises of a day with their number of sets (API 1.8.0+), else 4 sets each. */
export function daySlots(state: State, day: string): { id: string; sets: number; superset?: boolean }[] {
  const entry = state.days.find((d) => d.name === day);
  if (!entry) return [];
  return entry.slots ?? entry.exerciseIds.map((id) => ({ id, sets: SET_COUNT }));
}

/** Fresh training for a day, in the order of the day sheet; "Deload" is ticked while a deload is due. */
export function newDraft(state: State, day: string, date = todayIso()): Draft {
  const deload = deloadStatus(state, date).kind !== 'none';
  return {
    clientId: newClientId(),
    day,
    date,
    deload,
    note: '',
    items: daySlots(state, day).map((slot) => ({ ...newItem(state, slot.id, deload, slot.sets), superset: slot.superset === true })),
    touched: false,
    perSet: state.perSetWeight === true,
    plan: planOf(state, day),
  };
}

/** The day sheet's exercises and supersets as the app knows them. */
export function planOf(state: State, day: string): PlanSnapshot {
  const slots = daySlots(state, day);
  return { ids: slots.map((s) => s.id), supersets: slots.filter((s, i) => s.superset === true && i < slots.length - 1).map((s) => s.id) };
}

/** The training's exercises and supersets, in the form the day sheet takes them. */
export function planOfItems(items: DraftItem[]): PlanSnapshot {
  return { ids: items.map((i) => i.id), supersets: items.filter((i, index) => i.superset === true && index < items.length - 1).map((i) => i.id) };
}

/**
 * What the training changed against the plan, as lines for the question "nur heute / dauerhaft".
 * Empty when nothing changed (e.g. an exercise moved down and back up again).
 */
export function planChanges(plan: PlanSnapshot, items: DraftItem[], nameOf: (id: string) => string): string[] {
  const now = planOfItems(items);
  const lines: string[] = [];
  for (const id of plan.ids) if (!now.ids.includes(id)) lines.push(`entfernt: ${nameOf(id)}`);
  for (const id of now.ids) if (!plan.ids.includes(id)) lines.push(`neu: ${nameOf(id)}`);
  const kept = (ids: string[], other: string[]) => ids.filter((id) => other.includes(id));
  if (kept(plan.ids, now.ids).join() !== kept(now.ids, plan.ids).join()) lines.push('Reihenfolge geändert');
  const pairs = (p: PlanSnapshot) => p.supersets.map((id) => `${id}>${p.ids[p.ids.indexOf(id) + 1]}`).sort();
  const before = pairs(plan);
  const after = pairs(now);
  for (const pair of after) if (!before.includes(pair)) lines.push(`Supersatz: ${pair.split('>').map(nameOf).join(' + ')}`);
  // a superset that ended because one of its exercises was removed needs no own line
  for (const pair of before) {
    if (!after.includes(pair) && pair.split('>').every((id) => now.ids.includes(id))) lines.push(`Supersatz gelöst: ${pair.split('>').map(nameOf).join(' + ')}`);
  }
  return lines;
}

/** "72,5" -> 72.5; '' or invalid -> null */
export function parseKg(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Input that needs fixing: the date, or in exercise itemIndex the weight ('kg'),
 * the weight of one set ('kg-<index>', mode "Gewicht pro Satz"), the reps of one set (its index),
 * or the weight or reps of a drop set ('drop-kg-<index>', 'drop-<index>').
 */
export type InvalidField = 'date' | 'kg' | `kg-${number}` | `drop-kg-${number}` | `drop-${number}` | number;

/**
 * Weight of a new drop: 20 % below the weight before it (the last drop, else the last set),
 * rounded down to the exercise's weight step (0,5 kg without one); '' if nothing sensible is left.
 */
export function dropKg(item: DraftItem, perSet: boolean, increment: number): string {
  const lastDrop = item.drops?.[item.drops.length - 1];
  let base = lastDrop ? parseKg(lastDrop.kg) : null;
  if (base === null) {
    const done = item.reps.map((r, i) => (r.trim() !== '' ? i : -1)).filter((i) => i >= 0);
    const index = done.length ? done[done.length - 1] : item.reps.length - 1;
    base = parseKg(perSet ? item.kgs?.[index] ?? '' : item.kg);
  }
  if (base === null || base <= 0) return '';
  const step = increment > 0 ? increment : 0.5;
  const kg = Math.floor((base * DROP_FACTOR) / step + 1e-9) * step;
  return kg > 0 ? formatNumber(Math.round(kg * 1000) / 1000) : '';
}

export type BuildResult =
  | { payload: SavePayload; sets: number }
  | { error: string; itemIndex?: number; field?: InvalidField };

/** Checks the inputs and builds the saveTraining payload (section 4.3). */
export function buildPayload(draft: Draft): BuildResult {
  const exercises: SavePayload['exercises'] = [];
  let sets = 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) return { error: 'Bitte ein Datum wählen.', field: 'date' };
  if (draft.date > todayIso()) return { error: 'Das Datum liegt in der Zukunft.', field: 'date' };
  for (const [itemIndex, item] of draft.items.entries()) {
    if (item.test) {                                             // 1RM test: weight only, always 1 rep
      const kg = parseKg(item.kg);
      if (kg === null) return { error: `Beim 1RM-Test „${item.name}“ fehlt das Gewicht.`, itemIndex, field: 'kg' };
      exercises.push({ id: item.id, sets: [{ kg, reps: 1 }], failure: false, test: true });
      sets++;
      continue;
    }
    const filled = item.reps.map((r) => r.trim());
    const drops = (item.drops ?? []).map((d) => ({ kg: d.kg.trim(), reps: d.reps.trim() }));
    if (filled.every((r) => r === '')) {
      if (drops.some((d) => d.reps !== '')) return { error: `Bei „${item.name}“ gibt es einen Drop-Satz, aber keinen normalen Satz.`, itemIndex, field: 0 };
      continue;                                                  // exercise not done
    }
    const shared = draft.perSet ? null : parseKg(item.kg);
    if (!draft.perSet && shared === null) return { error: `Bei „${item.name}“ fehlt das Gewicht.`, itemIndex, field: 'kg' };
    const done: SaveExercise['sets'] = [];
    for (let i = 0; i < filled.length; i++) {
      if (filled[i] === '') continue;
      const value = Number(filled[i]);
      if (!Number.isInteger(value) || value <= 0) {
        return { error: `Bei „${item.name}“ ist Satz ${i + 1} keine gültige Wiederholungszahl.`, itemIndex, field: i };
      }
      const kg = draft.perSet ? parseKg(item.kgs?.[i] ?? '') : shared;
      if (kg === null) return { error: `Bei „${item.name}“ fehlt in Satz ${i + 1} das Gewicht.`, itemIndex, field: `kg-${i}` };
      done.push({ kg, reps: value });
      sets++;
    }
    const doneDrops: { kg: number; reps: number }[] = [];
    for (const [i, drop] of drops.entries()) {
      if (drop.reps === '') continue;                            // drop prepared but not done
      const value = Number(drop.reps);
      if (!Number.isInteger(value) || value <= 0) {
        return { error: `Bei „${item.name}“ ist Drop ${i + 1} keine gültige Wiederholungszahl.`, itemIndex, field: `drop-${i}` };
      }
      const kg = parseKg(drop.kg);
      if (kg === null) return { error: `Bei „${item.name}“ fehlt bei Drop ${i + 1} das Gewicht.`, itemIndex, field: `drop-kg-${i}` };
      doneDrops.push({ kg, reps: value });
    }
    // the failure mark is no longer asked in the app; the log column stays for older entries
    exercises.push({ id: item.id, sets: done, failure: false, limited: item.limited ? (item.reason ?? '').trim() : null,
      ...(doneDrops.length ? { drops: doneDrops } : {}) });
  }
  if (sets === 0) return { error: 'Es ist noch kein Satz eingetragen.' };
  return {
    sets,
    payload: {
      clientId: draft.clientId,
      day: draft.day,
      date: draft.date,
      deload: draft.deload,
      note: draft.note.trim(),
      exercises,
    },
  };
}

// ----- supersets -----

/** Exercises in blocks: a superset joins an exercise with the next ones as long as they are linked. */
export function supersetBlocks(items: { superset?: boolean }[]): { start: number; indexes: number[] }[] {
  const result: { start: number; indexes: number[] }[] = [];
  items.forEach((item, index) => {
    const previous = index > 0 ? items[index - 1] : null;
    if (previous?.superset && result.length) result[result.length - 1].indexes.push(index);
    else result.push({ start: index, indexes: [index] });
  });
  return result;
}

/**
 * Moves an exercise one step; false if it cannot move. Inside a superset it swaps places with its partner
 * and the superset stays. At the edge of a superset (or as a single exercise) its whole block moves past
 * the neighbouring block, so a superset never links itself to another exercise by moving.
 */
export function moveItem(items: { superset?: boolean }[], index: number, direction: -1 | 1): boolean {
  const other = index + direction;
  if (other < 0 || other >= items.length) return false;
  const list = supersetBlocks(items);
  const at = list.findIndex((b) => b.indexes.includes(index));
  const block = list[at];
  if (block.indexes.includes(other)) {
    [items[index], items[other]] = [items[other], items[index]];
    // the link marks "joined with the next one": it belongs to the place, not to the exercise
    block.indexes.forEach((i, k) => { items[i].superset = k < block.indexes.length - 1; });
    return true;
  }
  const neighbour = list[at + direction];
  const first = direction < 0 ? neighbour : block;
  const second = direction < 0 ? block : neighbour;
  // the last exercise of a block is linked to nothing (a stray link at the very end would join it after the move)
  for (const b of [first, second]) items[b.indexes[b.indexes.length - 1]].superset = false;
  const moved = [...second.indexes, ...first.indexes].map((i) => items[i]);
  items.splice(first.start, moved.length, ...moved);
  return true;
}

/**
 * What to do with the plan when saving: nothing (no change, a deload, or changes that cancel out),
 * write it without a question (the day had no exercises yet), or ask with these change lines.
 */
export function planDecision(draft: Draft, state: State, nameOf: (id: string) => string):
  { kind: 'keep' } | { kind: 'write' } | { kind: 'ask'; changes: string[] } {
  if (!draft.planChanged || draft.deload) return { kind: 'keep' };
  // drafts from before 1.14 have no snapshot: the app wrote every change at once, so the sheet matches
  const plan = draft.plan ?? planOf(state, draft.day);
  const changes = planChanges(plan, draft.items, nameOf);
  if (!changes.length) return { kind: 'keep' };
  return plan.ids.length ? { kind: 'ask', changes } : { kind: 'write' };
}

export interface OpenExercise {
  index: number;                     // position in the training
  name: string;
  missing: number[];                 // set numbers (1-based) without reps
  empty: boolean;                    // nothing entered at all
}

/**
 * Exercises with sets that are still open (no reps) when saving; warm-up exercises are left out.
 * A set taken away with "− Satz" is gone and so not open.
 */
export function openSets(draft: Draft, isWarmUp: (id: string) => boolean): OpenExercise[] {
  return draft.items.flatMap((item, index) => {
    if (isWarmUp(item.id)) return [];
    const missing = item.reps.map((r, i) => (r.trim() === '' ? i + 1 : 0)).filter((n) => n > 0);
    return missing.length ? [{ index, name: item.name, missing, empty: missing.length === item.reps.length }] : [];
  });
}

/** "Satz 3", "Satz 2 und 3", "Satz 1, 2 und 4" or "noch nichts eingetragen". */
export function openSetsText(open: OpenExercise): string {
  if (open.empty) return 'noch nichts eingetragen';
  const n = open.missing;
  return n.length === 1 ? `Satz ${n[0]}` : `Satz ${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}`;
}

/** List view: moves a whole block (one exercise or a superset) past the neighbouring block; false at the edge. */
export function moveBlock(items: { superset?: boolean }[], index: number, direction: -1 | 1): boolean {
  const block = supersetBlocks(items).find((b) => b.indexes.includes(index));
  if (!block) return false;
  return moveItem(items, direction < 0 ? block.indexes[0] : block.indexes[block.indexes.length - 1], direction);
}

/**
 * List view: moves one exercise. Inside its superset it swaps with its partner and the superset stays.
 * Pulled across the edge of its superset, the superset is dissolved and the exercise moves on alone
 * past the neighbouring block, so it never joins another superset by being dragged.
 */
export function moveSingle(items: { superset?: boolean }[], index: number, direction: -1 | 1): boolean {
  const block = supersetBlocks(items).find((b) => b.indexes.includes(index));
  if (!block) return false;
  const last = block.indexes.length - 1;
  const leaving = block.indexes.length > 1 && block.indexes.indexOf(index) === (direction < 0 ? 0 : last);
  if (leaving) {
    const outside = direction < 0 ? block.indexes[0] - 1 : block.indexes[last] + 1;
    if (outside < 0 || outside >= items.length) return false;   // nothing to move past: the superset stays
    for (const i of block.indexes) items[i].superset = false;
  }
  return moveItem(items, index, direction);
}
