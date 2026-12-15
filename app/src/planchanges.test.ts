import { describe, expect, it } from 'vitest';
import type { State } from './api';
import { moveItem, newDraft, newItem, planChanges, planDecision, type Draft } from './draft';

const ex = (id: string, name: string) => ({ id, name, muscleGroup: 'X', type: 'Isolation', repsMin: 8, repsMax: 12,
  increment: 1.25, weightType: 'Gesamt', active: true, note: '', barWeight: null });
const state: State = {
  apiVersion: '1.10.0',
  days: [
    { name: 'Upper', lastDate: null, exerciseIds: ['A', 'B', 'C', 'D'],
      slots: [{ id: 'A', sets: 4 }, { id: 'B', sets: 3 }, { id: 'C', sets: 3, superset: true }, { id: 'D', sets: 3 }] },
    { name: 'Neu', lastDate: null, exerciseIds: [], slots: [] },
  ],
  exercises: [ex('A', 'Schrägbank'), ex('B', 'Fliegende'), ex('C', 'Trizeps'), ex('D', 'Preacher'), ex('E', 'Lu Raises')],
  history: {},
} as unknown as State;
const name = (id: string) => state.exercises.find((e) => e.id === id)?.name ?? id;
const draft = (day = 'Upper'): Draft => newDraft(state, day, '2026-12-13');

describe('plan changes during a training', () => {
  it('a training as planned changes nothing', () => {
    const d = draft();
    expect(planDecision(d, state, name)).toEqual({ kind: 'keep' });
  });
  it('lists removed, added and swapped exercises (the 06.12. case) and asks', () => {
    const d = draft();
    d.items.splice(2, 2);                              // Trizeps + Preacher left out
    d.items.push(newItem(state, 'E', false));         // Lu Raises instead
    d.planChanged = true;
    expect(planDecision(d, state, name)).toEqual({ kind: 'ask',
      changes: ['entfernt: Trizeps', 'entfernt: Preacher', 'neu: Lu Raises'] });
  });
  it('order and supersets', () => {
    const d = draft();
    moveItem(d.items, 1, -1);                          // Fliegende before Schrägbank
    d.items[0].superset = true;                        // and linked with it
    d.items[2].superset = false;                       // Trizeps + Preacher split
    d.planChanged = true;
    expect(planChanges(d.plan!, d.items, name)).toEqual(['Reihenfolge geändert', 'Supersatz: Fliegende + Schrägbank', 'Supersatz gelöst: Trizeps + Preacher']);
  });
  it('a superset moved as a whole is no superset change, only the order', () => {
    const d = draft();
    moveItem(d.items, 2, -1);                          // Trizeps at the top of its superset: the block moves up
    expect(planChanges(d.plan!, d.items, name)).toEqual(['Reihenfolge geändert']);
  });
  it('changes that cancel out need no question', () => {
    const d = draft();
    moveItem(d.items, 0, 1);
    moveItem(d.items, 1, -1);
    d.planChanged = true;
    expect(planDecision(d, state, name)).toEqual({ kind: 'keep' });
  });
  it('a deload never changes the plan', () => {
    const d = draft();
    d.items.pop();
    d.planChanged = true;
    d.deload = true;
    expect(planDecision(d, state, name)).toEqual({ kind: 'keep' });
  });
  it('a new, empty day is always written, without a question', () => {
    const d = draft('Neu');
    d.items.push(newItem(state, 'A', false), newItem(state, 'B', false));
    d.planChanged = true;
    expect(planDecision(d, state, name)).toEqual({ kind: 'write' });
  });
  it('a removed exercise does not also report its superset as split', () => {
    const d = draft();
    d.items.splice(3, 1);                              // Preacher out: Trizeps + Preacher ends with it
    d.items[2].superset = false;
    expect(planChanges(d.plan!, d.items, name)).toEqual(['entfernt: Preacher']);
  });
  it('a draft from before 1.14 (no snapshot) compares with the day as the app knows it', () => {
    const d = draft();
    delete d.plan;
    d.items.pop();
    d.planChanged = true;
    expect(planDecision(d, state, name)).toEqual({ kind: 'ask', changes: ['entfernt: Preacher'] });
  });
});
