import { describe, expect, it } from 'vitest';

import { INITIAL_SESSION } from '../../../src/agent/session-state.js';
import { SessionStore } from '../../../src/agent/session-store.js';
import { someString } from '../../support/data.js';

describe('SessionStore', () => {
  it('Can_start_from_the_initial_session', () => {
    expect(new SessionStore().state).toBe(INITIAL_SESSION);
  });

  it('Can_replace_the_state_with_a_change', () => {
    const store = new SessionStore();
    const query = someString();

    // When
    store.update((state) => ({ ...state, lastQuery: query }));

    // Then
    expect(store.state).toEqual({ ...INITIAL_SESSION, lastQuery: query });
  });

  it('Can_count_user_turns_and_keep_the_latest_words', () => {
    const store = new SessionStore();
    const latest = someString();

    // When
    store.recordUserTurn(someString());
    store.recordUserTurn(latest);

    // Then
    expect(store.state).toMatchObject({ userTurns: 2, lastUserText: latest });
  });
});
