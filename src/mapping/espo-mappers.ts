import type { z } from 'zod';

import { CrmResponseError } from '../common/errors.js';
import {
  callRecordSchema,
  createdRecordSchema,
  namedRecordListSchema,
} from '../espo/api-schemas.js';
import { fromApiDateTime } from '../espo/crm-time.js';
import type { AccountMatch, ContactRef, SavedCall } from '../espo/types.js';

function parseOrThrow<S extends z.ZodType>(schema: S, body: unknown, what: string): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new CrmResponseError(`Unexpected ${what} response from EspoCRM`, { cause: result.error });
  }
  return result.data;
}

export function toAccountMatches(body: unknown): readonly AccountMatch[] {
  return parseOrThrow(namedRecordListSchema, body, 'account search').list.map((record) => ({
    id: record.id,
    name: record.name,
  }));
}

export function toContactRefs(body: unknown): readonly ContactRef[] {
  return parseOrThrow(namedRecordListSchema, body, 'account contacts').list.map((record) => ({
    id: record.id,
    name: record.name,
  }));
}

export function toCreatedId(body: unknown): string {
  return parseOrThrow(createdRecordSchema, body, 'create').id;
}

export function toSavedCall(body: unknown): SavedCall {
  const record = parseOrThrow(callRecordSchema, body, 'call');
  const start = fromApiDateTime(record.dateStart);
  const end = fromApiDateTime(record.dateEnd);
  if (start === undefined || end === undefined) {
    throw new CrmResponseError(`Call ${record.id} has dates EspoCRM did not format as expected`);
  }
  return {
    id: record.id,
    name: record.name,
    status: record.status,
    start,
    end,
    durationSeconds: record.duration,
    parentId: record.parentId,
    contacts: record.contactsIds.map((id) => ({ id, name: record.contactsNames[id] ?? '' })),
  };
}
