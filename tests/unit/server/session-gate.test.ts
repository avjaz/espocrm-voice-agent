import { describe, expect, it } from 'vitest';

import { SessionGate } from '../../../src/server/session-gate.js';

describe('SessionGate', () => {
  it('Can_let_one_session_in_and_turn_the_next_away', () => {
    const gate = new SessionGate();

    // When
    const first = gate.tryEnter();
    const second = gate.tryEnter();

    // Then
    expect(first).toBeTypeOf('function');
    expect(second).toBeUndefined();
    expect(gate.busy).toBe(true);
  });

  it('Can_open_again_once_the_session_releases_it', () => {
    const gate = new SessionGate();
    gate.tryEnter()?.();

    // When
    const next = gate.tryEnter();

    // Then
    expect(next).toBeTypeOf('function');
  });

  it('Can_ignore_a_stale_release_from_an_earlier_session', () => {
    const gate = new SessionGate();
    const stale = gate.tryEnter();
    stale?.();
    gate.tryEnter();

    // When
    stale?.();

    // Then
    expect(gate.busy).toBe(true);
  });
});
