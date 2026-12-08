/**
 * Combat conditions, optionally on a timer.
 *
 * A combatant's conditions used to be plain names ("Stunned"). They still can
 * be — that is what every older encounter holds, and it means "until the DM
 * removes it" — but an entry can now also carry a duration that the tracker
 * counts down and clears by itself.
 *
 * `rounds` counts the affected creature's own turns: "Stunned, 1 round, end of
 * turn" runs out at the end of that creature's next turn. `endOfCombat` never
 * ticks; it is there so a condition can say so out loud.
 *
 * Since 1.2 a condition that runs out is not removed by default: it stays on
 * the combatant flagged `expired` (rounds 0) until the DM confirms and removes
 * it, unless the "auto-remove expired conditions" setting is on.
 */

export const CONDITION_EXPIRIES = ["startOfTurn", "endOfTurn", "endOfCombat"] as const;
export type ConditionExpiry = (typeof CONDITION_EXPIRIES)[number];

export type TimedCondition = {
  name: string;
  rounds?: number;
  expiry?: ConditionExpiry;
  /** The countdown reached zero and the DM hasn't removed it yet. */
  expired?: boolean;
};

export type ConditionEntry = string | TimedCondition;

export function conditionName(entry: ConditionEntry): string {
  return typeof entry === "string" ? entry : entry.name;
}

export function conditionNames(entries: ConditionEntry[] | null | undefined): string[] {
  return (entries ?? []).map(conditionName);
}

/** The timer on an entry, or null for an untimed one. */
export function conditionTimer(
  entry: ConditionEntry,
): { rounds?: number; expiry: ConditionExpiry; expired: boolean } | null {
  if (typeof entry === "string" || !entry.expiry) return null;
  return { rounds: entry.rounds, expiry: entry.expiry, expired: entry.expired === true };
}

export function isExpired(entry: ConditionEntry): boolean {
  return typeof entry !== "string" && entry.expired === true;
}

/** The list without the named condition. */
export function withoutCondition(entries: ConditionEntry[], name: string): ConditionEntry[] {
  return entries.filter((entry) => conditionName(entry) !== name);
}

/**
 * Count down the conditions whose timer runs out at `phase` of the creature's
 * own turn. Returns the new list and the names that just ran out. A condition
 * that runs out stays in the list flagged `expired`, or is dropped when
 * `autoRemove` is set. Already-expired entries don't tick again. The list
 * comes back as the same array when nothing changed, so a caller can skip a
 * save.
 */
export function tickConditions(
  entries: ConditionEntry[],
  phase: "startOfTurn" | "endOfTurn",
  options: { autoRemove?: boolean } = {},
): { next: ConditionEntry[]; expired: string[] } {
  let changed = false;
  const expired: string[] = [];
  const next: ConditionEntry[] = [];
  for (const entry of entries) {
    if (
      typeof entry === "string" ||
      entry.expired ||
      entry.expiry !== phase ||
      entry.rounds === undefined
    ) {
      next.push(entry);
      continue;
    }
    changed = true;
    const rounds = entry.rounds - 1;
    if (rounds > 0) {
      next.push({ ...entry, rounds });
      continue;
    }
    expired.push(entry.name);
    if (!options.autoRemove) next.push({ ...entry, rounds: 0, expired: true });
  }
  return { next: changed ? next : entries, expired };
}
