import type Anthropic from '@anthropic-ai/sdk';

/** The one model call the conversation needs; the port lets tests run without an API key. */
export interface ModelClient {
  create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
}

export class AnthropicModelClient implements ModelClient {
  constructor(private readonly client: Anthropic) {}

  async create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
    return this.client.messages.create(params);
  }
}
