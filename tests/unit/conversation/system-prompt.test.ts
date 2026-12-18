import { describe, expect, it } from 'vitest';

import { buildSystemPrompt } from '../../../src/conversation/system-prompt.js';

describe('buildSystemPrompt', () => {
  it('Can_state_the_crm_date_and_time_in_utc', () => {
    const actual = buildSystemPrompt(new Date('2026-12-16T23:15:00Z'));

    expect(actual).toContain('Wednesday, 16 December 2026, 23:15 UTC');
  });

  it('Can_carry_the_save_and_honesty_rules', () => {
    const actual = buildSystemPrompt(new Date());

    expect(actual).toContain('Save with save_call only after the user clearly says yes');
    expect(actual).toContain('Only describe an action after its tool result is back');
    expect(actual).toContain('change only that field');
    expect(actual).toContain('search straight away instead of asking for it');
    expect(actual).toContain('Say it as something starting, never as done');
    expect(actual).toContain('A step that was not run because they spoke has not happened');
    expect(actual).toContain('ask one short question instead of guessing');
  });

  it('Can_stay_identical_for_the_same_start_so_the_prompt_cache_holds', () => {
    const start = new Date();

    expect(buildSystemPrompt(start)).toBe(buildSystemPrompt(new Date(start.getTime())));
  });
});
