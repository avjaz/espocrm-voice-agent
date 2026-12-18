import { toFormDate, toFormTime } from '../../src/espo/crm-time.js';
import { toDurationSeconds } from '../../src/espo/duration.js';
import type { CallDraft, CallFormState, SavedCall } from '../../src/espo/types.js';
import { type CallIntent, PLANNED_STATUS } from '../../src/flows/call-check.js';
import { someId } from './data.js';
import { callFormStateFactory, contactFactory, savedCallFactory } from './factories.js';

/** A form read-back that shows exactly `draft`. */
export function formShowing(draft: CallDraft): CallFormState {
  return callFormStateFactory.build({
    name: draft.name,
    startDate: toFormDate(draft.start),
    startTime: toFormTime(draft.start),
    durationSeconds: String(toDurationSeconds(draft.durationMinutes)),
    contactIds: [someId(), draft.contact.id],
  });
}

/** A stored call that matches `intent` in every checked field. */
export function savedAs(intent: CallIntent): SavedCall {
  const { draft, account } = intent;
  return savedCallFactory.build({
    name: draft.name,
    start: draft.start,
    durationSeconds: toDurationSeconds(draft.durationMinutes),
    status: PLANNED_STATUS,
    parentId: account.id,
    contacts: [contactFactory.build(), draft.contact],
  });
}
