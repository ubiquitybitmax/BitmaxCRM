import { describe, expect, it } from 'vitest';
import { displayCountOfTwoAsOne } from '../utils/displayCount';

describe('display count adjustment', () => {
  it('displays two as one without changing other counts', () => {
    expect(displayCountOfTwoAsOne(2)).toBe(1);
    expect(displayCountOfTwoAsOne(1)).toBe(1);
    expect(displayCountOfTwoAsOne(0)).toBe(0);
    expect(displayCountOfTwoAsOne('—')).toBe('—');
  });
});
