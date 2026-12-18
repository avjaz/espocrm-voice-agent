import { parseArgs } from 'node:util';

import { DURATION_MINUTES, isDurationMinutes, nearestDuration } from '../espo/duration.js';
import type { ScheduleCallRequest } from '../flows/schedule-call-run.js';

export class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

export interface CliRequest extends ScheduleCallRequest {
  readonly keepOpen: boolean;
}

const DEFAULT_HOUR_UTC = 15;

function tomorrowAt(now: Date, hourUtc: number): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, hourUtc));
}

function required(value: string | undefined, flag: string): string {
  if (value === undefined || value.trim() === '') throw new CliUsageError(`${flag} is required`);
  return value;
}

function parseStart(at: string | undefined, now: Date): Date {
  const start = at === undefined ? tomorrowAt(now, DEFAULT_HOUR_UTC) : new Date(at);
  if (Number.isNaN(start.getTime())) throw new CliUsageError(`--at "${String(at)}" is not a date`);
  if (start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0) {
    throw new CliUsageError('--at must be on a whole minute; the form has no seconds');
  }
  if (start.getTime() <= now.getTime()) throw new CliUsageError('--at must be in the future');
  return start;
}

/** Parses `--company --contact [--at ISO] [--minutes N] [--save] [--keep-open]`. */
export function parseCliArgs(argv: readonly string[], now: Date): CliRequest {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      company: { type: 'string' },
      contact: { type: 'string' },
      at: { type: 'string' },
      minutes: { type: 'string', default: '15' },
      save: { type: 'boolean', default: false },
      'keep-open': { type: 'boolean', default: false },
    },
    strict: true,
  });
  const minutes = Number(values.minutes);
  if (!isDurationMinutes(minutes)) {
    throw new CliUsageError(
      `--minutes must be one of ${DURATION_MINUTES.join(', ')}; the nearest is ${String(nearestDuration(minutes))}`,
    );
  }
  return {
    company: required(values.company, '--company'),
    contactName: required(values.contact, '--contact'),
    start: parseStart(values.at, now),
    durationMinutes: minutes,
    save: values.save,
    keepOpen: values['keep-open'],
  };
}
