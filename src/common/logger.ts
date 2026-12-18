import { pino } from 'pino';

/** Logs go to stderr so the agent's narration on stdout stays readable. */
export const logger = pino({ name: 'cedric-espo-agent' }, pino.destination(2));
