import type { CallIntent } from '../flows/call-check.js';
import { completeDraft, type SessionState } from './session-state.js';

export type SaveCheck =
  | { readonly allowed: true; readonly intent: CallIntent }
  | { readonly allowed: false; readonly reason: string };

/** Lower case, punctuation dropped and spaces collapsed, so a quote survives speech-to-text. */
export function normaliseSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function refuse(reason: string): SaveCheck {
  return { allowed: false, reason };
}

/**
 * Saving needs a form whose current contents were read back to the user, and a later user turn
 * that the agent quotes as the yes. The server checks the quote against what the user really said.
 */
export function checkSave(state: SessionState, userConfirmation: string): SaveCheck {
  const { screen } = state;
  if (screen.kind !== 'form') return refuse('There is no call form open to save.');
  if (state.checkedVersion !== state.formVersion) {
    return refuse(
      'The form has changed since it was last read back. Call read_back, tell the user the details and ask again.',
    );
  }
  if (state.userTurns <= state.checkedAtTurn) {
    return refuse('The user has not answered since the read-back. Ask them whether to save.');
  }
  const quote = normaliseSpeech(userConfirmation);
  if (quote === '' || !normaliseSpeech(state.lastUserText).includes(quote)) {
    return refuse(
      "user_confirmation must quote the user's latest words, in which they agreed to save.",
    );
  }
  const draft = completeDraft(state.draft);
  if (draft === undefined) return refuse('The call is missing details. Call read_back first.');
  return { allowed: true, intent: { draft, account: screen.account } };
}
