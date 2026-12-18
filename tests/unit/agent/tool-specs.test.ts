import { describe, expect, it } from 'vitest';

import { isToolName, TOOL_SPECS, toolDefinitions } from '../../../src/agent/tool-specs.js';
import { someString } from '../../support/data.js';

describe('tool-specs', () => {
  it('Can_list_every_tool_with_a_json_schema_for_its_input', () => {
    // When
    const actual = toolDefinitions();

    // Then
    expect(actual.map((tool) => tool.name)).toEqual(Object.keys(TOOL_SPECS));
    actual.forEach((tool) => {
      expect(tool.description).not.toBe('');
      expect(tool.inputSchema).toMatchObject({ type: 'object' });
    });
  });

  it('Can_require_the_users_words_to_save', () => {
    const saveCall = toolDefinitions().find((tool) => tool.name === 'save_call');

    expect(saveCall?.inputSchema).toMatchObject({ required: ['user_confirmation'] });
  });

  it('Can_tell_tool_names_from_other_strings', () => {
    expect(isToolName('read_back')).toBe(true);
    expect(isToolName(someString())).toBe(false);
    expect(isToolName('toString')).toBe(false);
  });

  it.each([
    ['2026-12-18T15:00:00Z', true],
    ['2026-12-18T15:00:00+13:00', false],
    ['tomorrow at 3', false],
  ])('Can_accept_only_utc_iso_starts_%j', (start, valid) => {
    expect(TOOL_SPECS.set_start.input.safeParse({ start }).success).toBe(valid);
  });
});
