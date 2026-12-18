import type { DurationMinutes } from './duration.js';

export interface AccountMatch {
  readonly id: string;
  readonly name: string;
}

export interface ContactRef {
  readonly id: string;
  readonly name: string;
}

/** What the agent intends to put in the Schedule Call form. */
export interface CallDraft {
  readonly name: string;
  readonly start: Date;
  readonly durationMinutes: DurationMinutes;
  readonly contact: ContactRef;
}

/** What the Schedule Call form actually shows right now. */
export interface CallFormState {
  readonly name: string;
  readonly startDate: string;
  readonly startTime: string;
  readonly endDate: string;
  readonly endTime: string;
  readonly durationSeconds: string;
  readonly contactIds: readonly string[];
}

/** A call as stored in the CRM. */
export interface SavedCall {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly start: Date;
  readonly end: Date;
  readonly durationSeconds: number;
  readonly parentId: string | null;
  readonly contacts: readonly ContactRef[];
}
