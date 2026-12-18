import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AmbiguousMatchError } from '../../src/common/errors.js';
import { type App, compose } from '../../src/composition.js';
import { loadConfig } from '../../src/config.js';

// Runs against the live, shared public demo. Other visitors can change its data, so these tests
// only rely on the seed records and never save anything.

function tomorrowAtUtc(hour: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, hour));
}

describe('EspoCRM demo (live)', () => {
  const said: string[] = [];
  let app: App;

  beforeAll(async () => {
    app = await compose(loadConfig({ ...process.env, HEADLESS: process.env.HEADLESS ?? 'true' }), {
      say: (text) => said.push(text),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('Can_ask_which_account_when_two_irvings_match', async () => {
    // When
    const actual: unknown = await app.scheduleCall
      .run({
        company: 'Irving',
        contactName: 'Joseph Phillips',
        start: tomorrowAtUtc(15),
        durationMinutes: 15,
        save: false,
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );

    // Then
    expect(actual).toBeInstanceOf(AmbiguousMatchError);
    const candidates = actual instanceof AmbiguousMatchError ? actual.candidates : [];
    expect(candidates).toContain("Irving's Sport Goods");
    expect(candidates).toContain("Irving's Sport Goods Branch");
  });

  it('Can_fill_the_schedule_call_form_and_cancel_without_saving', async () => {
    const start = tomorrowAtUtc(15);

    // When
    const actual = await app.scheduleCall.run({
      company: "Irving's Sport Goods",
      contactName: 'Joseph',
      start,
      durationMinutes: 15,
      save: false,
    });

    // Then
    expect(actual).toMatchObject({
      saved: false,
      draft: { name: 'Call with Joseph Phillips', start, durationMinutes: 15 },
    });
    expect(said.at(-1)).toBe('Dry run, so I closed the form without saving.');
  });
});
