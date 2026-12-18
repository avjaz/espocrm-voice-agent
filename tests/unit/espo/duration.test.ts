import { describe, expect, it } from 'vitest';

import {
  DURATION_MINUTES,
  isDurationMinutes,
  nearestDuration,
  toDurationSeconds,
} from '../../../src/espo/duration.js';
import { someDuration } from '../../support/data.js';

describe('duration', () => {
  it('Can_accept_a_length_the_dropdown_offers', () => {
    expect(isDurationMinutes(someDuration())).toBe(true);
  });

  it('Can_reject_a_length_the_dropdown_does_not_offer', () => {
    expect(isDurationMinutes(someDuration() + 1)).toBe(false);
  });

  it.each([
    [1, 5],
    [12, 10],
    [13, 15],
    [20, 15],
    [40, 45],
    [90, 60],
    [500, 120],
  ])('Can_suggest_the_nearest_length_to_%i_minutes', (minutes, expected) => {
    expect(nearestDuration(minutes)).toBe(expected);
  });

  it('Can_convert_minutes_to_the_seconds_the_dropdown_uses', () => {
    const minutes = someDuration();

    expect(toDurationSeconds(minutes)).toBe(minutes * 60);
  });

  it('Can_list_lengths_in_ascending_order', () => {
    expect([...DURATION_MINUTES].sort((a, b) => a - b)).toEqual([...DURATION_MINUTES]);
  });
});
