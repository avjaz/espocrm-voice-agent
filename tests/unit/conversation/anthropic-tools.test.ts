import { describe, expect, it } from 'vitest';

import { toolDefinitions } from '../../../src/agent/tool-specs.js';
import { toAnthropicTools } from '../../../src/conversation/anthropic-tools.js';
import { someString } from '../../support/data.js';

describe('toAnthropicTools', () => {
  it('Can_convert_tool_definitions_without_the_schema_marker', () => {
    const name = 'read_back';
    const description = someString();

    // When
    const actual = toAnthropicTools([
      {
        name,
        description,
        inputSchema: { $schema: someString(), type: 'object', properties: {} },
      },
    ]);

    // Then
    expect(actual).toEqual([
      { name, description, input_schema: { type: 'object', properties: {} } },
    ]);
  });

  it('Can_convert_every_agent_tool', () => {
    const actual = toAnthropicTools(toolDefinitions());

    expect(actual).toHaveLength(toolDefinitions().length);
    actual.forEach((tool) => {
      expect(tool.input_schema).not.toHaveProperty('$schema');
    });
  });
});
