/** The only call lengths the demo's Duration dropdown offers, in minutes. */
export const DURATION_MINUTES = [5, 10, 15, 30, 45, 60, 120] as const;

export type DurationMinutes = (typeof DURATION_MINUTES)[number];

export function isDurationMinutes(minutes: number): minutes is DurationMinutes {
  return DURATION_MINUTES.some((allowed) => allowed === minutes);
}

/** The nearest length the dropdown offers, so the agent can suggest it out loud. */
export function nearestDuration(minutes: number): DurationMinutes {
  return DURATION_MINUTES.reduce<DurationMinutes>(
    (best, candidate) =>
      Math.abs(candidate - minutes) < Math.abs(best - minutes) ? candidate : best,
    DURATION_MINUTES[0],
  );
}

export function toDurationSeconds(minutes: DurationMinutes): number {
  return minutes * 60;
}
