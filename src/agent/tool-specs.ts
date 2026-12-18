import { z } from 'zod';

const noInput = z.object({});

/** Every tool the agent can call: what it does (for the model) and what input it takes. */
export const TOOL_SPECS = {
  find_accounts: {
    description:
      'Search CRM accounts by company name on screen. Returns the matches. If there is more than one, ask the user which; if none, ask them to check the name.',
    input: z.object({ query: z.string().trim().min(1).describe('Company name, or part of it') }),
  },
  open_account: {
    description:
      "Open one account from the latest find_accounts result and list its contacts. Can't run while the call form is open.",
    input: z.object({ account_id: z.string().min(1).describe('id from find_accounts') }),
  },
  open_call_form: {
    description:
      "Open Schedule Call on the open account's page. The duration starts at the default of 15 minutes.",
    input: noInput,
  },
  set_contact: {
    description:
      'Make this contact the call attendee and name the call "Call with <contact>". Replaces any earlier contact.',
    input: z.object({ contact_id: z.string().min(1).describe('id from open_account') }),
  },
  set_start: {
    description: 'Set the call start. Times are UTC, as the CRM shows them.',
    input: z.object({
      start: z.iso
        .datetime()
        .describe('UTC start as ISO 8601 with Z, whole minutes, e.g. 2026-12-18T15:00:00Z'),
    }),
  },
  set_duration: {
    description: 'Set the call length. The form offers 5, 10, 15, 30, 45, 60 or 120 minutes.',
    input: z.object({ minutes: z.number().int().positive() }),
  },
  read_back: {
    description:
      'Read the form as the screen shows it. When complete, tell the user the summary and ask whether to save. Call it again after any change.',
    input: noInput,
  },
  save_call: {
    description:
      "Save the call. Only after read_back, and only once the user has clearly said yes since then. Quote the user's words of agreement. Afterwards the saved call is checked and shown on the calendar.",
    input: z.object({
      user_confirmation: z.string().trim().min(1).describe("The user's own words agreeing to save"),
    }),
  },
  cancel_call_form: {
    description: 'Close the call form without saving.',
    input: noInput,
  },
} as const;

export type ToolName = keyof typeof TOOL_SPECS;

export interface ToolDefinition {
  readonly name: ToolName;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}

export function isToolName(name: string): name is ToolName {
  return Object.hasOwn(TOOL_SPECS, name);
}

/** The tools in the JSON Schema form that model APIs take. */
export function toolDefinitions(): readonly ToolDefinition[] {
  return Object.keys(TOOL_SPECS)
    .filter(isToolName)
    .map((name) => ({
      name,
      description: TOOL_SPECS[name].description,
      inputSchema: z.toJSONSchema(TOOL_SPECS[name].input),
    }));
}
