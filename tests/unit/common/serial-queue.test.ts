import { describe, expect, it } from 'vitest';

import { SerialQueue } from '../../../src/common/serial-queue.js';
import { someString } from '../../support/data.js';

describe('SerialQueue', () => {
  it('Can_run_tasks_one_at_a_time_in_order', async () => {
    const queue = new SerialQueue();
    const events: string[] = [];
    let releaseFirst = (): void => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    // When
    const first = queue.run(async () => {
      events.push('first started');
      await firstGate;
      events.push('first finished');
      return 1;
    });
    const second = queue.run(() => {
      events.push('second started');
      return Promise.resolve(2);
    });
    await Promise.resolve();
    releaseFirst();

    // Then
    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(events).toEqual(['first started', 'first finished', 'second started']);
  });

  it('Can_keep_going_after_a_task_fails', async () => {
    const queue = new SerialQueue();
    const message = someString();
    const value = someString();

    // When
    const failed = queue.run(() => Promise.reject(new Error(message)));
    const next = queue.run(() => Promise.resolve(value));

    // Then
    await expect(failed).rejects.toThrow(message);
    expect(await next).toBe(value);
  });
});
