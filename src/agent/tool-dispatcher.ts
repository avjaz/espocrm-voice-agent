import { z } from 'zod';

import { ToolRefusal } from '../common/errors.js';
import { logger } from '../common/logger.js';
import type { SerialQueue } from '../common/serial-queue.js';
import { toUserMessage } from '../flows/failure-messages.js';
import type { AccountTools } from './account-tools.js';
import type { FormTools } from './form-tools.js';
import type { SaveTool } from './save-tool.js';
import { isToolName, TOOL_SPECS, type ToolName } from './tool-specs.js';

const log = logger.child({ module: 'tool-dispatcher' });

export type ToolOutcome =
  { readonly ok: true; readonly result: unknown } | { readonly ok: false; readonly error: string };

function parse<S extends z.ZodType>(name: ToolName, schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ToolRefusal(`Invalid input for ${name}: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

/** What the agent is told when a tool fails: its own fixable problems, or a plain fault. */
export function toFailure(name: string, error: unknown): ToolOutcome {
  if (error instanceof ToolRefusal) return { ok: false, error: error.message };
  const message = toUserMessage(error);
  if (message !== undefined) return { ok: false, error: message };
  log.error({ tool: name, err: error }, 'Tool failed');
  const detail = error instanceof Error ? error.message : String(error);
  return {
    ok: false,
    error: `The CRM didn't respond as expected (${detail}). Tell the user, and don't say the step happened.`,
  };
}

/** Runs the agent's tool calls one at a time, so no browser action is ever cut short. */
export class ToolDispatcher {
  constructor(
    private readonly queue: SerialQueue,
    private readonly accounts: AccountTools,
    private readonly form: FormTools,
    private readonly saving: SaveTool,
  ) {}

  run(name: string, input: unknown): Promise<ToolOutcome> {
    return this.queue.run(async () => {
      try {
        const result = await this.call(name, input);
        log.info({ tool: name }, 'Tool ran');
        return { ok: true, result };
      } catch (e) {
        return toFailure(name, e);
      }
    });
  }

  private call(name: string, input: unknown): Promise<unknown> {
    if (!isToolName(name)) throw new ToolRefusal(`There is no tool called ${name}.`);
    switch (name) {
      case 'find_accounts':
        return this.accounts.findAccounts(parse(name, TOOL_SPECS[name].input, input).query);
      case 'open_account':
        return this.accounts.openAccount(parse(name, TOOL_SPECS[name].input, input).account_id);
      case 'open_call_form':
        return this.form.openCallForm();
      case 'set_contact':
        return this.form.setContact(parse(name, TOOL_SPECS[name].input, input).contact_id);
      case 'set_start':
        return this.form.setStart(new Date(parse(name, TOOL_SPECS[name].input, input).start));
      case 'set_duration':
        return this.form.setDuration(parse(name, TOOL_SPECS[name].input, input).minutes);
      case 'read_back':
        return this.form.readBack();
      case 'save_call':
        return this.saving.saveCall(parse(name, TOOL_SPECS[name].input, input).user_confirmation);
      case 'cancel_call_form':
        return this.form.cancel();
    }
  }
}
