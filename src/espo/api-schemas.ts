import { z } from 'zod';

/** Shape of an EspoCRM list response, keeping only what the agent reads. */
export const namedRecordListSchema = z.object({
  list: z.array(z.object({ id: z.string(), name: z.string() })),
});

export const createdRecordSchema = z.object({ id: z.string() });

export const callRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  dateStart: z.string(),
  dateEnd: z.string(),
  duration: z.number(),
  parentId: z.string().nullable(),
  contactsIds: z.array(z.string()),
  contactsNames: z.record(z.string(), z.string()),
});
