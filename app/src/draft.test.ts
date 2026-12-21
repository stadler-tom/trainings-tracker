import { describe, expect, it } from 'vitest';
import type { State } from './api';
import { buildPayload, moveBlock, moveSingle, newDraft, newItem, openSets, openSetsText, parseKg, todayIso, type Draft } from './draft';

const state: State = {
  apiVersion: '1.1.0',
  days: [{ name: 'Push', lastDate: '2026-11-04', exerciseIds: ['E06', 'E08', 'E99'] }],
  exercises: [
    { id: 'E06', name: 'Schrägbankdrücken Multipresse', muscleGroup: 'Brust', type: 'Grundübung', repsMin: 6, repsMax: 10,
      increment: 2.5, weightType: 'Gesamt', active: true, note: '', barWeight: 0 },
    { id: 'E08', name: 'Kabel-Fliegende stehend (mittig)', muscleGroup: 'Brust', type: 'Isolation', repsMin: 10, repsMax: 15,
      increment: 1.25, weightType: 'pro Seite', active: true, note: '', barWeight: null },
  ],
  history: {
    E06: { lastSession: { date: '2026-11-04', sets: [1, 2, 3].map((set) => ({ set, kg: 40, reps: 8, failure: false })) },
      bestE1rm: 50.67, bestRepsAtZero: 0 },
  },
};

function draftWith(items: Partial<Draft['items'][number]>[]): Draft {
  const draft = newDraft(state, 'Push', '2026-11-12');
  draft.items = items.map((i, n) => ({ ...draft.items[n], ...i }));
  return draft;
}

describe('newDraft', () => {
  it('prefills the target weight, leaves reps empty and keeps the slot order', () => {
    const draft = newDraft(state, 'Push', '2026-11-12');
    expect(draft.items.map((i) => i.id)).toEqual(['E06', 'E08', 'E99']);
    expect(draft.items[0].kg).toBe('40');
    expect(draft.items[0].reps).toEqual(['', '', '', '']);
    expect(draft.items[1].kg).toBe('');               // no history: find the weight
    expect(draft.items[2].name).toBe('E99');          // unknown id stays visible
    expect(draft.touched).toBe(false);
    expect(draft.clientId).not.toBe(newDraft(state, 'Push').clientId);
  });
});

describe('newItem', () => {
  it('added weight without history starts at 0 kg, other types stay empty', () => {
    const withPullUp: State = { ...state, exercises: [...state.exercises,
      { id: 'E30', name: 'Klimmzüge', muscleGroup: 'Rücken', type: 'Grundübung', repsMin: 6, repsMax: 10,
        increment: 2.5, weightType: 'Zusatzgewicht', active: true, note: '', barWeight: null }] };
    expect(newItem(withPullUp, 'E30', false).kg).toBe('0');
    expect(newItem(withPullUp, 'E08', false).kg).toBe('');
  });
});

describe('parseKg', () => {
  it('accepts decimal comma and point', () => {
    expect(parseKg('72,5')).toBe(72.5);
    expect(parseKg('0')).toBe(0);
    expect(parseKg(' ')).toBeNull();
    expect(parseKg('abc')).toBeNull();
    expect(parseKg('-5')).toBeNull();
  });
});

describe('buildPayload', () => {
  it('builds the payload, skips exercises without sets and sends no failure mark (no longer asked)', () => {
    const result = buildPayload(draftWith([{ reps: ['8', '8', '', '7'], failure: true }, {}, {}]));
    expect('payload' in result && result.payload.exercises).toEqual([
      { id: 'E06', sets: [{ kg: 40, reps: 8 }, { kg: 40, reps: 8 }, { kg: 40, reps: 7 }], failure: false, limited: null },
    ]);
    expect('sets' in result && result.sets).toBe(3);
  });
  it('rejects reps without weight', () => {
    expect(buildPayload(draftWith([{ kg: '', reps: ['8', '', '', ''] }, {}, {}]))).toEqual({
      error: 'Bei „Schrägbankdrücken Multipresse“ fehlt das Gewicht.', itemIndex: 0, field: 'kg',
    });
  });
  it('rejects invalid reps', () => {
    expect(buildPayload(draftWith([{ reps: ['8', '7,5', '', ''] }, {}, {}]))).toEqual({
      error: 'Bei „Schrägbankdrücken Multipresse“ ist Satz 2 keine gültige Wiederholungszahl.', itemIndex: 0, field: 1,
    });
  });
  it('needs a date that is not in the future', () => {
    const noDate = { ...draftWith([{ reps: ['8', '', '', ''] }, {}, {}]), date: '' };
    expect(buildPayload(noDate)).toEqual({ error: 'Bitte ein Datum wählen.', field: 'date' });
    const future = { ...draftWith([{ reps: ['8', '', '', ''] }, {}, {}]), date: '2999-01-01' };
    expect(buildPayload(future)).toEqual({ error: 'Das Datum liegt in der Zukunft.', field: 'date' });
  });
  it('needs at least one set', () => {
    expect(buildPayload(draftWith([{}, {}, {}]))).toEqual({ error: 'Es ist noch kein Satz eingetragen.' });
  });
});

describe('todayIso', () => {
  it('uses the local date', () => {
    expect(todayIso(new Date(2026, 10, 2, 23, 30))).toBe('2026-11-02');
  });
});


describe('openSets', () => {
  const item = (id: string, name: string, reps: string[]) => ({ id, name, kg: '50', reps, failure: false });
  const draft = (items: ReturnType<typeof item>[]) => ({ clientId: 'c', day: 'Beine', date: '2026-12-20', deload: false, note: '', items, touched: true });
  it('lists open sets, empty exercises, and skips warm-ups and finished ones', () => {
    const open = openSets(draft([
      item('W1', 'Band', ['', '']),
      item('E1', 'Kniebeuge', ['8', '8', '7', '']),
      item('E2', 'Beinbeuger', ['10', '', '']),
      item('E3', 'Wadenheben', ['', '', '']),
      item('E4', 'Beinpresse', ['12', '11', '10']),
    ]), (id) => id === 'W1');
    expect(open.map((o) => `${o.name}: ${openSetsText(o)}`)).toEqual([
      'Kniebeuge: Satz 4', 'Beinbeuger: Satz 2 und 3', 'Wadenheben: noch nichts eingetragen',
    ]);
    expect(open.map((o) => o.index)).toEqual([1, 2, 3]);
  });
  it('three missing sets in a list', () => {
    expect(openSetsText({ index: 0, name: 'X', missing: [1, 2, 4], empty: false })).toBe('Satz 1, 2 und 4');
  });
  it('all done: nothing to warn about', () => {
    expect(openSets(draft([item('E1', 'Kniebeuge', ['8', '8'])]), () => false)).toEqual([]);
  });
});

describe('list view drag', () => {
  // A, [B+C superset], D
  const list = () => [{ id: 'A' }, { id: 'B', superset: true }, { id: 'C', superset: false }, { id: 'D' }] as { id: string; superset?: boolean }[];
  const order = (items: { id: string; superset?: boolean }[]) => items.map((i) => i.id + (i.superset ? '+' : '')).join(' ');

  it('a superset moves as a whole block', () => {
    const items = list();
    expect(moveBlock(items, 2, -1)).toBe(true);
    expect(order(items)).toBe('B+ C A D');
    expect(moveBlock(items, 0, -1)).toBe(false);
  });
  it('a single exercise jumps over a whole superset and does not join it', () => {
    const items = list();
    expect(moveSingle(items, 0, 1)).toBe(true);
    expect(order(items)).toBe('B+ C A D');
  });
  it('inside a superset the exercises swap and the superset stays', () => {
    const items = list();
    expect(moveSingle(items, 1, 1)).toBe(true);
    expect(order(items)).toBe('A C+ B D');
  });
  it('pulled out of its superset, the superset is dissolved', () => {
    const items = list();
    expect(moveSingle(items, 2, 1)).toBe(true);
    expect(order(items)).toBe('A B D C');
    const up = list();
    expect(moveSingle(up, 1, -1)).toBe(true);
    expect(order(up)).toBe('B A C D');
  });
  it('at the very edge nothing moves and the superset stays', () => {
    const items = [{ id: 'B', superset: true }, { id: 'C' }];
    expect(moveSingle(items, 0, -1)).toBe(false);
    expect(order(items)).toBe('B+ C');
  });
});
