import { CallVerificationError, ToolRefusal } from '../common/errors.js';
import { logger } from '../common/logger.js';
import type { CallCalendar, CallForm, CallReader } from '../espo/ports.js';
import { describeDraft, findSavedDiscrepancies } from '../flows/call-check.js';
import { checkSave } from './save-guard.js';
import { EMPTY_DRAFT } from './session-state.js';
import type { SessionStore } from './session-store.js';

const log = logger.child({ module: 'save-tool' });

export interface SavedResult {
  readonly callId: string;
  readonly summary: string;
  readonly shownOnCalendar: boolean;
}

/** Saves only behind the guard, then proves the save: stored fields first, then the calendar. */
export class SaveTool {
  constructor(
    private readonly store: SessionStore,
    private readonly form: CallForm,
    private readonly records: CallReader,
    private readonly calendar: CallCalendar,
  ) {}

  async saveCall(userConfirmation: string): Promise<SavedResult> {
    const check = checkSave(this.store.state, userConfirmation);
    if (!check.allowed) throw new ToolRefusal(check.reason);
    const { intent } = check;
    const callId = await this.form.save();
    this.store.update((state) => ({
      ...state,
      screen: { kind: 'account', account: intent.account },
      draft: EMPTY_DRAFT,
      checkedVersion: null,
    }));
    const call = await this.records.get(callId);
    const problems = findSavedDiscrepancies(call, intent);
    if (problems.length > 0) {
      log.error({ callId, problems }, 'Saved call does not match the request');
      throw new CallVerificationError(`Saved call ${callId} does not match the request`, problems);
    }
    const shownOnCalendar = await this.calendar.showCall(call);
    this.store.update((state) => ({ ...state, screen: { kind: 'other' } }));
    return { callId, summary: describeDraft(intent), shownOnCalendar };
  }
}
