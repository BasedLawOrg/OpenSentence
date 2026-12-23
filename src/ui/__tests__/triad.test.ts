import { describe, expect, it } from 'vitest';
import { offenseById } from '../../data/openpc';
import { count } from '../../engine/__tests__/build';
import { triadFor } from '../Charges';

const labels = (id: string, o = {}) => Object.values(triadFor(count(1, id, { attempt: 'half', ...o }), offenseById.get(id)!)!);
describe('term buttons', () => {
  it('show the same attempt terms the engine uses', () => {
    expect(labels('pc-86')).toEqual(['1y 4m', '2y', '3y']);
    expect(labels('pc-85')).toEqual(['1y 6m', '2y', '3y']);
    expect(labels('pc-37')).toEqual(['5y', '7y', '9y']);
  });
});
