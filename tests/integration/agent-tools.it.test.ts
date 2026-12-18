import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { ToolOutcome } from '../../src/agent/tool-dispatcher.js';
import { type App, compose } from '../../src/composition.js';
import { loadConfig } from '../../src/config.js';

// A scripted conversation through the agent's tools against the live, shared demo. It relies only
// on seed records and cancels the form at the end, so nothing is saved.

const namedList = z.array(z.object({ id: z.string(), name: z.string() }));
const foundSchema = z.object({ matches: namedList });
const openedSchema = z.object({ contacts: namedList });

type Named = z.output<typeof namedList>[number];

function tomorrowAtUtc(hour: number): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, hour),
  ).toISOString();
}

function resultOf(outcome: ToolOutcome): unknown {
  if (!outcome.ok) throw new Error(`Tool failed: ${outcome.error}`);
  return outcome.result;
}

function named(list: readonly Named[], name: string): Named {
  const found = list.find((item) => item.name === name);
  if (found === undefined) throw new Error(`${name} not in ${JSON.stringify(list)}`);
  return found;
}

describe('Agent tools on the EspoCRM demo (live)', () => {
  let app: App;

  beforeAll(async () => {
    app = await compose(loadConfig({ ...process.env, HEADLESS: process.env.HEADLESS ?? 'true' }), {
      say: () => undefined,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('Can_fill_correct_guard_and_cancel_a_call_through_the_tools', async () => {
    const { tools, session } = app.agent;

    // "I want to call someone from Irving" -> two matches, the agent asks which.
    const { matches } = foundSchema.parse(
      resultOf(await tools.run('find_accounts', { query: 'Irving' })),
    );
    const main = named(matches, "Irving's Sport Goods");
    const branch = named(matches, "Irving's Sport Goods Branch");

    // "The main one, Joseph" -> open, fill.
    const { contacts } = openedSchema.parse(
      resultOf(await tools.run('open_account', { account_id: main.id })),
    );
    const joseph = named(contacts, 'Joseph Phillips');
    const stanley = named(contacts, 'Stanley Evans');
    resultOf(await tools.run('open_call_form', {}));
    resultOf(await tools.run('set_contact', { contact_id: joseph.id }));
    resultOf(await tools.run('set_start', { start: tomorrowAtUtc(15) }));

    // "Actually, Stanley, for 30 minutes" -> only those fields change.
    resultOf(await tools.run('set_contact', { contact_id: stanley.id }));
    resultOf(await tools.run('set_duration', { minutes: 30 }));
    const readBack = resultOf(await tools.run('read_back', {}));
    expect(readBack).toMatchObject({ complete: true });
    expect(JSON.stringify(readBack)).toContain('Call with Stanley Evans');

    // The model tries to save before the user answered -> refused.
    const early = await tools.run('save_call', { user_confirmation: 'yes' });
    expect(early.ok).toBe(false);

    // "No, cancel that; the other Irving's" -> cancel, then the branch, found by searching again.
    session.recordUserTurn("No, cancel that. I meant the other Irving's.");
    resultOf(await tools.run('cancel_call_form', {}));
    const other = resultOf(await tools.run('open_account', { account_id: branch.id }));
    expect(other).toMatchObject({ account: { name: "Irving's Sport Goods Branch" } });
  });
});
