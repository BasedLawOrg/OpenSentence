import { describe, expect, it } from 'vitest';
import { goldenCases } from './golden-cases';

describe('golden tests (BUILD_PLAN.md section 10)', () => {
  const cases = goldenCases();
  it('covers all 19', () => expect(cases.map(c => c.n)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1)));
  for (const g of cases) describe(`${g.n}. ${g.title}`, () => {
    for (const c of g.checks) it(c.what, () => expect(c.actual).toEqual(c.expected));
  });
});
