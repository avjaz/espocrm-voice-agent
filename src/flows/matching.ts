import { AmbiguousMatchError, NoMatchError } from '../common/errors.js';

export interface Named {
  readonly name: string;
}

/** Case-, space- and apostrophe-insensitive, since speech-to-text often drops apostrophes. */
function normalise(text: string): string {
  return text.trim().toLowerCase().replace(/['’]/g, '');
}

function onlyOne<T>(items: readonly T[]): T | undefined {
  return items.length === 1 ? items[0] : undefined;
}

/**
 * Picks the single record the user meant: an exact name match wins, otherwise a unique partial
 * match. Throws so the agent can ask the user, never guess.
 */
export function pickOne<T extends Named>(items: readonly T[], query: string, what: string): T {
  const wanted = normalise(query);
  if (wanted === '') throw new NoMatchError(`No ${what} name was given`, query);
  const exact = items.filter((item) => normalise(item.name) === wanted);
  const candidates =
    exact.length > 0 ? exact : items.filter((item) => normalise(item.name).includes(wanted));
  const chosen = onlyOne(candidates);
  if (chosen !== undefined) return chosen;
  if (candidates.length === 0) throw new NoMatchError(`No ${what} matches "${query}"`, query);
  throw new AmbiguousMatchError(
    `${String(candidates.length)} ${what}s match "${query}"`,
    query,
    candidates.map((candidate) => candidate.name),
  );
}
