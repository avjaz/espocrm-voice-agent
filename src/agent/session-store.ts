import { INITIAL_SESSION, type SessionState } from './session-state.js';

/** Holds one conversation's state; every change replaces the whole value. */
export class SessionStore {
  private current: SessionState = INITIAL_SESSION;

  get state(): SessionState {
    return this.current;
  }

  update(change: (state: SessionState) => SessionState): void {
    this.current = change(this.current);
  }

  /** Called with each thing the user says, before the agent acts on it. */
  recordUserTurn(text: string): void {
    this.update((state) => ({ ...state, userTurns: state.userTurns + 1, lastUserText: text }));
  }
}
