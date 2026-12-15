import { describe, expect, it } from 'vitest';
import { moveItem, supersetBlocks, type DraftItem } from './draft';

const item = (id: string, superset = false) => ({ id, superset, reps: ['', ''] }) as unknown as DraftItem;
/** "A+B C": + joins with the next exercise. */
const show = (items: DraftItem[]) => supersetBlocks(items).map((b) => b.indexes.map((i) => items[i].id).join('+')).join(' ');

describe('moving exercises with supersets', () => {
  it('a single exercise jumps over a whole superset (the reported bug: A+B C, C up)', () => {
    const items = [item('A', true), item('B'), item('C')];
    expect(moveItem(items, 2, -1)).toBe(true);
    expect(show(items)).toBe('C A+B');
  });
  it('a superset moves down as a whole', () => {
    const items = [item('A', true), item('B'), item('C')];
    moveItem(items, 0, 1);       // A is at the top edge of its block, moving down swaps inside the block
    expect(show(items)).toBe('B+A C');
    moveItem(items, 1, 1);       // A is now the last of the block: the block moves past C
    expect(show(items)).toBe('C B+A');
  });
  it('inside a superset the partners swap and stay linked', () => {
    const items = [item('A', true), item('B'), item('C')];
    moveItem(items, 1, -1);
    expect(show(items)).toBe('B+A C');
    expect(items.map((i) => i.superset)).toEqual([true, false, false]);
  });
  it('a single exercise moves down past a superset', () => {
    const items = [item('D'), item('A', true), item('B')];
    moveItem(items, 0, 1);
    expect(show(items)).toBe('A+B D');
  });
  it('two supersets swap as blocks', () => {
    const items = [item('A', true), item('B'), item('C', true), item('D')];
    moveItem(items, 2, -1);
    expect(show(items)).toBe('C+D A+B');
  });
  it('a stray link on the last exercise does not join it after a move', () => {
    const items = [item('A'), item('C', true)];
    moveItem(items, 1, -1);
    expect(show(items)).toBe('C A');
  });
  it('cannot move past the ends', () => {
    const items = [item('A', true), item('B')];
    expect(moveItem(items, 0, -1)).toBe(false);
    expect(moveItem(items, 1, 1)).toBe(false);
    expect(show(items)).toBe('A+B');
  });
});
