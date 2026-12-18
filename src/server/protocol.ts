import { z } from 'zod';

/** What the page may send: what the user said, as recognised by the browser. */
export const clientMessageSchema = z.object({
  type: z.literal('user'),
  text: z.string().trim().min(1).max(2000),
  /** The user spoke over the agent's reply. */
  interrupted: z.boolean().default(false),
});

export type ClientMessage = z.output<typeof clientMessageSchema>;

export const toolStatusSchema = z.enum(['started', 'ok', 'error']);

export type ToolStatus = z.output<typeof toolStatusSchema>;

/** What the server sends the page; the page validates it with this schema too. */
export const serverMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), minutes: z.number() }),
  z.object({ type: z.literal('busy') }),
  z.object({ type: z.literal('heard'), text: z.string() }),
  z.object({ type: z.literal('said'), text: z.string() }),
  z.object({
    type: z.literal('tool'),
    name: z.string(),
    status: toolStatusSchema,
    detail: z.string(),
  }),
  z.object({ type: z.literal('frame'), jpeg: z.string() }),
  z.object({ type: z.literal('ended'), reason: z.string() }),
]);

export type ServerMessage = Readonly<z.output<typeof serverMessageSchema>>;

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** A server message, or undefined if `raw` isn't one. */
export function parseServerMessage(raw: string): ServerMessage | undefined {
  const parsed = serverMessageSchema.safeParse(parseJson(raw));
  return parsed.success ? parsed.data : undefined;
}

/** The message, or undefined for anything that isn't valid JSON of the expected shape. */
export function parseClientMessage(raw: string): ClientMessage | undefined {
  const parsed = clientMessageSchema.safeParse(parseJson(raw));
  return parsed.success ? parsed.data : undefined;
}
