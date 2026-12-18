import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import { AnthropicModelClient } from '../../../src/conversation/model-client.js';
import { reply } from '../../support/messages.js';

describe('AnthropicModelClient', () => {
  it('Can_send_a_request_to_the_messages_api', async () => {
    const client = mockDeep<Anthropic>();
    const message = reply([]);
    client.messages.create.mockResolvedValue(message);
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: 'claude-haiku-5-5',
      max_tokens: 1,
      messages: [],
    };

    // When
    const actual = await new AnthropicModelClient(client).create(params);

    // Then
    expect(actual).toBe(message);
    expect(client.messages.create).toHaveBeenCalledExactlyOnceWith(params);
  });
});
