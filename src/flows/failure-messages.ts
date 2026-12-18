import { AmbiguousMatchError, CallVerificationError, NoMatchError } from '../common/errors.js';

/**
 * Turns the failures the user can act on into what the agent should say next. Anything else
 * (a page that didn't load, a broken response) returns undefined and is treated as a fault.
 */
export function toUserMessage(error: unknown): string | undefined {
  if (error instanceof AmbiguousMatchError) {
    return `${error.message}: ${error.candidates.join('; ')}. Which one did you mean?`;
  }
  if (error instanceof NoMatchError) {
    return `${error.message}. Could you check the name or spell it for me?`;
  }
  if (error instanceof CallVerificationError) {
    return `${error.message}, so I haven't reported it as done: ${error.discrepancies.join('; ')}.`;
  }
  return undefined;
}
