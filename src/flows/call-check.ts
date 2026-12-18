import { toFormDate, toFormTime } from '../espo/crm-time.js';
import { toDurationSeconds } from '../espo/duration.js';
import type { AccountMatch, CallDraft, CallFormState, SavedCall } from '../espo/types.js';

export const PLANNED_STATUS = 'Planned';

/** A draft plus the account it belongs to, i.e. everything the agent meant to save. */
export interface CallIntent {
  readonly draft: CallDraft;
  readonly account: AccountMatch;
}

/** Differences between what the form shows and what the agent typed, before Save. */
export function findFormDiscrepancies(form: CallFormState, draft: CallDraft): readonly string[] {
  const expectations: readonly (readonly [string, string, string])[] = [
    ['name', form.name, draft.name],
    ['start date', form.startDate, toFormDate(draft.start)],
    ['start time', form.startTime, toFormTime(draft.start)],
    ['duration', form.durationSeconds, String(toDurationSeconds(draft.durationMinutes))],
  ];
  const mismatches = expectations
    .filter(([, actual, expected]) => actual !== expected)
    .map(([field, actual, expected]) => `${field} shows "${actual}", expected "${expected}"`);
  return form.contactIds.includes(draft.contact.id)
    ? mismatches
    : [...mismatches, `${draft.contact.name} is not listed as an attendee`];
}

/** Differences between the stored call and what the agent meant to save. */
export function findSavedDiscrepancies(call: SavedCall, intent: CallIntent): readonly string[] {
  const { draft, account } = intent;
  const checks: readonly (readonly [boolean, string])[] = [
    [call.name === draft.name, `name is "${call.name}"`],
    [call.start.getTime() === draft.start.getTime(), `starts ${call.start.toISOString()}`],
    [
      call.durationSeconds === toDurationSeconds(draft.durationMinutes),
      `lasts ${String(call.durationSeconds)}s`,
    ],
    [call.status === PLANNED_STATUS, `status is "${call.status}"`],
    [call.parentId === account.id, `is not linked to ${account.name}`],
    [
      call.contacts.some((contact) => contact.id === draft.contact.id),
      `does not include ${draft.contact.name}`,
    ],
  ];
  return checks.filter(([ok]) => !ok).map(([, problem]) => problem);
}

/** A plain sentence the agent can say back before saving. */
export function describeDraft(intent: CallIntent): string {
  const { draft, account } = intent;
  const end = new Date(draft.start.getTime() + toDurationSeconds(draft.durationMinutes) * 1000);
  return (
    `"${draft.name}" for ${account.name}, on ${toFormDate(draft.start)} ` +
    `from ${toFormTime(draft.start)} to ${toFormTime(end)} UTC, with ${draft.contact.name}.`
  );
}
