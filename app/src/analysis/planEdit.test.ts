import { describe, expect, it } from 'vitest';
import { dayNameError, exerciseErrors, formOf } from './planEdit';
import { byMuscleGroup, exerciseInput, groupErrors, planMinutes, scriptTooOld } from './planEdit';
import type { Exercise } from '../api';

const bench: Exercise = { id: 'E1', name: 'Bankdrücken', muscleGroup: 'Brust', type: 'Grundübung', repsMin: 6, repsMax: 10,
  increment: 2.5, weightType: 'Gesamt', active: true, note: '', barWeight: 20 };

describe('dayNameError', () => {
  it('accepts a new name and keeps the own name', () => {
    expect(dayNameError('Arme', ['Push', 'Pull'])).toBe('');
    expect(dayNameError('Push', ['Push', 'Pull'], 'Push')).toBe('');
  });
  it('rejects empty, taken, system and invalid names', () => {
    expect(dayNameError('  ', [])).toMatch('Namen');
    expect(dayNameError('push', ['Push'])).toMatch('gibt es schon');
    expect(dayNameError('Log', [])).toMatch('festes Blatt');
    expect(dayNameError('Tag 1/2', [])).toMatch('Zeichen');
  });
});

describe('exerciseErrors', () => {
  it('accepts a valid form and the exercise itself', () => {
    expect(exerciseErrors(formOf(bench), [bench], 'E1')).toEqual({});
  });
  it('finds duplicate names, wrong ranges and weights', () => {
    const form = { ...formOf(bench), repsMin: '12', repsMax: '8', increment: '0', barWeight: 'x' };
    const errors = exerciseErrors(form, [bench]);
    expect(Object.keys(errors).sort()).toEqual(['barWeight', 'increment', 'name', 'repsMax']);
  });
  it('needs no rep range for warm-up and takes a decimal comma', () => {
    const form = { ...formOf(undefined, 'Brust'), name: 'Außenrotation', type: 'Aufwärmen', repsMin: '', repsMax: '', increment: '1,25' };
    expect(exerciseErrors(form, [bench])).toEqual({});
  });
});

describe('byMuscleGroup', () => {
  it('sorts groups A–Z, keeps sheet order inside, empty group is Sonstige', () => {
    const list = [{ id: 'a', muscleGroup: 'Rücken' }, { id: 'b', muscleGroup: '' }, { id: 'c', muscleGroup: 'Brust' }, { id: 'd', muscleGroup: 'Rücken' }];
    expect(byMuscleGroup(list).map(([g, e]) => [g, e.map((x) => x.id).join('')])).toEqual([['Brust', 'c'], ['Rücken', 'ad'], ['Sonstige', 'b']]);
  });
});

describe('plan saving helpers', () => {
  it('needs script 1.12.0', () => {
    expect(scriptTooOld('1.11.1')).toContain('1.12.0');
    expect(scriptTooOld('1.12.0')).toBe('');
    expect(scriptTooOld('1.13.2')).toBe('');
  });
  it('turns the form into the API payload', () => {
    const form = { ...formOf(undefined, 'Brust'), name: ' Dips ', increment: '2,5', barWeight: '', repsMin: '6', repsMax: '10' };
    expect(exerciseInput(form, 'E10')).toMatchObject({ id: 'E10', name: 'Dips', increment: 2.5, barWeight: null, repsMin: 6, repsMax: 10 });
    expect(exerciseInput({ ...form, type: 'Aufwärmen' })).toMatchObject({ id: '', repsMin: null, repsMax: null });
  });
  it('checks muscle group rows', () => {
    const row = (key: string, name: string, min = '', max = '') => ({ key, original: '', name, min, max });
    expect(groupErrors([row('a', 'Brust', '10', '16'), row('b', 'Bauch')])).toEqual({});
    const e = groupErrors([row('a', 'Brust'), row('b', ' brust '), row('c', ''), row('d', 'X', '9', '4'), row('e', 'Y', '1,5')]);
    expect(Object.keys(e).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});

describe('planMinutes', () => {
  it('rounds up to the next quarter hour', () => {
    expect(planMinutes(0)).toBe(15);    // 10 min
    expect(planMinutes(14)).toBe(45);   // 45 min exactly
    expect(planMinutes(15)).toBe(60);   // 47.5 min
    expect(planMinutes(20)).toBe(60);   // 60 min exactly
  });
});
