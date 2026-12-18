import { Factory } from 'fishery';

import type {
  AccountMatch,
  CallDraft,
  CallFormState,
  ContactRef,
  SavedCall,
} from '../../src/espo/types.js';
import {
  someCompanyName,
  someDuration,
  someFutureInstant,
  someId,
  somePersonName,
  somePositiveInteger,
  someString,
} from './data.js';

export const accountFactory = Factory.define<AccountMatch>(() => ({
  id: someId(),
  name: someCompanyName(),
}));

export const contactFactory = Factory.define<ContactRef>(() => ({
  id: someId(),
  name: somePersonName(),
}));

export const callDraftFactory = Factory.define<CallDraft>(() => ({
  name: someString(),
  start: someFutureInstant(),
  durationMinutes: someDuration(),
  contact: contactFactory.build(),
}));

export const callFormStateFactory = Factory.define<CallFormState>(() => ({
  name: someString(),
  startDate: someString(),
  startTime: someString(),
  endDate: someString(),
  endTime: someString(),
  durationSeconds: String(somePositiveInteger()),
  contactIds: [someId()],
}));

export const savedCallFactory = Factory.define<SavedCall>(() => {
  const start = someFutureInstant();
  const durationSeconds = someDuration() * 60;
  return {
    id: someId(),
    name: someString(),
    status: someString(),
    start,
    end: new Date(start.getTime() + durationSeconds * 1000),
    durationSeconds,
    parentId: someId(),
    contacts: contactFactory.buildList(2),
  };
});
