import type Anthropic from '@anthropic-ai/sdk';

import type { ToolDefinition } from '../agent/tool-specs.js';

/** The agent's tools in the Messages API's shape. Zod's `$schema` marker is left out. */
export function toAnthropicTools(definitions: readonly ToolDefinition[]): Anthropic.Tool[] {
  return definitions.map(({ name, description, inputSchema }) => {
    const schema = Object.fromEntries(
      Object.entries(inputSchema).filter(([key]) => key !== '$schema'),
    );
    return { name, description, input_schema: { ...schema, type: 'object' } };
  });
}
