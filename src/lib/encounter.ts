/**
 * 5e encounter-difficulty math, in two rulesets:
 *
 *  - 2024 (the default): the 2024 Dungeon Master's Guide XP-budget method. See
 *    `XP_BUDGET_2024` below.
 *  - 2014: the 2014 DMG XP-threshold method with its encounter multiplier.
 *
 * The Encounter Builder rates a plan with `ratePlan`, under the ruleset the DM
 * picked. The combat tracker's live badge rates the running fight with
 * `rateLiveFight`, which applies the same function under the plan's ruleset,
 * or 2024 when the fight wasn't planned.
 *
 * Monster XP by challenge rating is the shared `CR_XP` table in
 * `src/lib/constants.ts`; the 2024 Monster Manual keeps the same values.
 */

import { CR_XP } from "@/lib/constants";
import type { CombatParticipant, EncounterPlan } from "@/db/schema";

export type Difficulty = "Trivial" | "Easy" | "Medium" | "Hard" | "Deadly";

/** Per-character XP thresholds by level: [easy, medium, hard, deadly]. */
const XP_THRESHOLDS: Record<number, [number, number, number, number]> = {
  1: [25, 50, 75, 100],
  2: [50, 100, 150, 200],
  3: [75, 150, 225, 400],
  4: [125, 250, 375, 500],
  5: [250, 500, 750, 1100],
  6: [300, 600, 900, 1400],
  7: [350, 750, 1100, 1700],
  8: [450, 900, 1400, 2100],
  9: [550, 1100, 1600, 2400],
  10: [600, 1200, 1900, 2800],
  11: [800, 1600, 2400, 3600],
  12: [1000, 2000, 3000, 4500],
  13: [1100, 2200, 3400, 5100],
  14: [1250, 2500, 3800, 5700],
  15: [1400, 2800, 4300, 6400],
  16: [1600, 3200, 4800, 7200],
  17: [2000, 3900, 5900, 8800],
  18: [2100, 4200, 6300, 9500],
  19: [2400, 4900, 7300, 10900],
  20: [2800, 5700, 8500, 12700],
};

export type PartyThresholds = {
  easy: number;
  medium: number;
  hard: number;
  deadly: number;
};

/** Sum each present character's thresholds into a party budget. */
export function partyThresholds(levels: number[]): PartyThresholds {
  const sum = { easy: 0, medium: 0, hard: 0, deadly: 0 };
  for (const lvl of levels) {
    const t = XP_THRESHOLDS[Math.max(1, Math.min(20, Math.round(lvl)))];
    sum.easy += t[0];
    sum.medium += t[1];
    sum.hard += t[2];
    sum.deadly += t[3];
  }
  return sum;
}

/**
 * The DMG's multiplier ladder. The ×0.5 and ×5 rungs are only reachable through
 * the party-size shift below: a lone monster against six or more characters, or
 * a horde of 15+ against a party of one or two.
 */
const MULTIPLIER_TIERS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];

function tierForCount(count: number): number {
  if (count <= 1) return 1;
  if (count === 2) return 2;
  if (count <= 6) return 3;
  if (count <= 10) return 4;
  if (count <= 14) return 5;
  return 6;
}

/**
 * Encounter XP multiplier for `monsterCount`, shifted one step by party size as
 * the DMG describes: a party of fewer than three uses the next multiplier up
 * (they feel the pressure sooner), a party of six or more the next one down.
 */
export function encounterMultiplier(monsterCount: number, partySize: number): number {
  if (monsterCount <= 0) return 1;
  let tier = tierForCount(monsterCount);
  if (partySize > 0 && partySize < 3) tier += 1;
  else if (partySize > 5) tier -= 1;
  tier = Math.max(0, Math.min(MULTIPLIER_TIERS.length - 1, tier));
  return MULTIPLIER_TIERS[tier];
}

/** XP for a challenge rating ("1/4", "5"…), or 0 for an unknown/blank CR. */
export function crToXp(cr: string | null | undefined): number {
  if (!cr) return 0;
  return CR_XP[cr.trim()] ?? 0;
}

/** Monster XP total × the group multiplier for a party of `partySize`. */
export function adjustedXp(monsterXps: number[], partySize: number): number {
  const total = monsterXps.reduce((a, b) => a + Math.max(0, b), 0);
  return Math.round(total * encounterMultiplier(monsterXps.length, partySize));
}

/** Which band an adjusted XP total falls in against a party's thresholds. */
export function difficulty(adjusted: number, thresholds: PartyThresholds): Difficulty {
  if (adjusted <= 0) return "Trivial";
  if (adjusted >= thresholds.deadly) return "Deadly";
  if (adjusted >= thresholds.hard) return "Hard";
  if (adjusted >= thresholds.medium) return "Medium";
  if (adjusted >= thresholds.easy) return "Easy";
  return "Trivial";
}

export type EncounterRating = {
  difficulty: Difficulty;
  totalXp: number;
  adjustedXp: number;
  multiplier: number;
  thresholds: PartyThresholds;
};

/** Rate a set of monsters (by XP) against a party (by character levels). */
export function rateEncounter(
  monsterXps: number[],
  partyLevels: number[],
): EncounterRating {
  const totalXp = monsterXps.reduce((a, b) => a + Math.max(0, b), 0);
  const multiplier = encounterMultiplier(monsterXps.length, partyLevels.length);
  const adjusted = adjustedXp(monsterXps, partyLevels.length);
  const thresholds = partyThresholds(partyLevels);
  const rated: Difficulty =
    partyLevels.length > 0 ? difficulty(adjusted, thresholds) : "Trivial";

  return { difficulty: rated, totalXp, adjustedXp: adjusted, multiplier, thresholds };
}

export const DIFFICULTY_STYLES: Record<Difficulty, string> = {
  Trivial: "text-muted-foreground",
  Easy: "text-success-text",
  Medium: "text-amber-400",
  Hard: "text-orange-400",
  Deadly: "text-danger",
};

/** Dictionary key for a difficulty band's display name. */
export function difficultyKey(d: Difficulty) {
  return `difficulty.${d.toLowerCase()}` as
    | "difficulty.trivial"
    | "difficulty.easy"
    | "difficulty.medium"
    | "difficulty.hard"
    | "difficulty.deadly";
}

/* -------------------------------------------------------------------------- */
/*  2024 rules: XP budget per character                                        */
/* -------------------------------------------------------------------------- */

/**
 * Source: Dungeon Master's Guide (2024), chapter 4, "Combat Encounters",
 * table "XP Budget per Character": the XP a fight may spend per character of
 * each level, at Low / Moderate / High difficulty.
 *
 * The 2024 method sums each character's budget into the party's, then adds up
 * the XP of every monster (by CR, from `CR_XP`). There is no multiplier for the
 * number of monsters, unlike 2014's.
 *
 * The book names three difficulties. The builder reports them on the familiar
 * four-band scale: Easy = within the Low budget, Medium = within Moderate,
 * Hard = within High, and Deadly = over the High budget (the book warns a
 * fight past High can be deadly).
 */
const XP_BUDGET_2024: Record<number, [low: number, moderate: number, high: number]> = {
  1: [50, 75, 100],
  2: [100, 150, 200],
  3: [150, 225, 400],
  4: [250, 375, 500],
  5: [500, 750, 1100],
  6: [600, 1000, 1400],
  7: [750, 1300, 1700],
  8: [1000, 1700, 2100],
  9: [1300, 2000, 2600],
  10: [1600, 2300, 3100],
  11: [1900, 2900, 4100],
  12: [2200, 3700, 4700],
  13: [2600, 4200, 5400],
  14: [2900, 4900, 6200],
  15: [3300, 5400, 7800],
  16: [3800, 6100, 9800],
  17: [4500, 7200, 11700],
  18: [5000, 8700, 14200],
  19: [5500, 10700, 17200],
  20: [6400, 13200, 22000],
};

export type Ruleset = "2024" | "2014";

export type PartyBudget2024 = { low: number; moderate: number; high: number };

/** The party's 2024 XP budget: every character's budget for their level, summed. */
export function partyBudget2024(levels: number[]): PartyBudget2024 {
  const sum = { low: 0, moderate: 0, high: 0 };
  for (const lvl of levels) {
    const b = XP_BUDGET_2024[Math.max(1, Math.min(20, Math.round(lvl)))];
    sum.low += b[0];
    sum.moderate += b[1];
    sum.high += b[2];
  }
  return sum;
}

/** Which band a monster XP total falls in against a 2024 party budget. */
export function difficulty2024(totalXp: number, budget: PartyBudget2024): Difficulty {
  if (totalXp <= 0) return "Trivial";
  if (totalXp <= budget.low) return "Easy";
  if (totalXp <= budget.moderate) return "Medium";
  if (totalXp <= budget.high) return "Hard";
  return "Deadly";
}

/** One column of the builder's band row: a difficulty and the XP that marks it. */
export type BudgetBand = {
  band: Exclude<Difficulty, "Trivial">;
  /**
   * 2024: the most XP that band may spend (its budget). 2014: the XP at which
   * that band starts (its threshold).
   */
  xp: number;
};

export type PlanRating = {
  ruleset: Ruleset;
  difficulty: Difficulty;
  /** Plain sum of the monsters' XP. */
  totalXp: number;
  /** What's compared with the bands: the total (2024) or multiplied total (2014). */
  comparedXp: number;
  /** 2014's group multiplier; always 1 under 2024. */
  multiplier: number;
  bands: BudgetBand[];
};

/** Rate a planned fight under either ruleset. */
export function ratePlan(ruleset: Ruleset, monsterXps: number[], partyLevels: number[]): PlanRating {
  if (ruleset === "2014") {
    const r = rateEncounter(monsterXps, partyLevels);
    return {
      ruleset,
      difficulty: r.difficulty,
      totalXp: r.totalXp,
      comparedXp: r.adjustedXp,
      multiplier: r.multiplier,
      bands: [
        { band: "Easy", xp: r.thresholds.easy },
        { band: "Medium", xp: r.thresholds.medium },
        { band: "Hard", xp: r.thresholds.hard },
        { band: "Deadly", xp: r.thresholds.deadly },
      ],
    };
  }
  const totalXp = monsterXps.reduce((a, b) => a + Math.max(0, b), 0);
  const budget = partyBudget2024(partyLevels);
  return {
    ruleset,
    difficulty: partyLevels.length > 0 ? difficulty2024(totalXp, budget) : "Trivial",
    totalXp,
    comparedXp: totalXp,
    multiplier: 1,
    bands: [
      { band: "Easy", xp: budget.low },
      { band: "Medium", xp: budget.moderate },
      { band: "Hard", xp: budget.high },
    ],
  };
}

/* -------------------------------------------------------------------------- */
/*  Rating the fight in progress                                               */
/* -------------------------------------------------------------------------- */

type FightParticipant = Pick<CombatParticipant, "entityId" | "entityType" | "xp">;

/**
 * The levels of everyone fighting on the party's side: each player character in
 * the fight once, then the plan's "N players at level X" rows.
 *
 * Those rows stand for players without a campaign character. If the DM later
 * adds a character the plan didn't list, that is taken to be one of them, so
 * the character fills the extra seat closest to its level rather than being
 * counted on top of it.
 */
function livePartyLevels(
  plan: EncounterPlan | null,
  participants: FightParticipant[],
  partyLevels: Record<number, number>,
): number[] {
  const planned = new Map<number, number>();
  for (const m of plan?.party ?? []) {
    if (m.characterId !== undefined) planned.set(m.characterId, m.level);
  }
  const seats = (plan?.extraParty ?? []).flatMap((e) => Array<number>(e.count).fill(e.level));

  const levels: number[] = [];
  const seen = new Set<number>();
  for (const p of participants) {
    if (p.entityType !== "character" || p.entityId === null || seen.has(p.entityId)) continue;
    seen.add(p.entityId);
    // A character deleted since still counts at the level planned.
    const level = partyLevels[p.entityId] ?? planned.get(p.entityId);
    if (!level) continue;
    levels.push(level);
    if (!planned.has(p.entityId) && seats.length > 0) {
      const distances = seats.map((seat) => Math.abs(seat - level));
      seats.splice(distances.indexOf(Math.min(...distances)), 1);
    }
  }
  return [...levels, ...seats];
}

/**
 * Rate the running fight the way the builder rated its plan. Null when there is
 * nothing to weigh: no players with a level, or no monsters with XP.
 *
 * `xp` on a participant marks a monster the builder put there, counted even at
 * 0 XP because 2014's multiplier counts heads. Other creatures count when their
 * stat block has XP. A stat block's current XP wins over the recorded one, as
 * it does when the plan is reopened in the builder.
 */
export function rateLiveFight(
  plan: EncounterPlan | null,
  participants: FightParticipant[],
  partyLevels: Record<number, number>,
  npcXp: Record<number, number>,
): PlanRating | null {
  const xps: number[] = [];
  for (const p of participants) {
    if (p.entityType === "character") continue;
    const current = p.entityId === null ? undefined : npcXp[p.entityId];
    if (p.xp === null && !current) continue;
    xps.push(current ?? p.xp ?? 0);
  }
  const levels = livePartyLevels(plan, participants, partyLevels);
  if (levels.length === 0 || xps.length === 0) return null;
  return ratePlan(plan?.ruleset ?? "2024", xps, levels);
}

/**
 * Whether a saved encounter still holds exactly who its plan lists. A fight
 * saved after reinforcements joined doesn't, and reopening its plan in the
 * builder would lose them.
 */
export function planMatchesRoster(plan: EncounterPlan, combatants: number): boolean {
  return combatants === plan.party.length + plan.monsters.reduce((n, m) => n + m.count, 0);
}

/**
 * The XP of a monster in a plan saved before participants recorded their own
 * (1.4), found by the name the builder gave it. Null when nothing matches.
 */
export function plannedXp(
  plan: EncounterPlan | null,
  participant: { name: string; groupLabel: string | null },
): number | null {
  const match = plan?.monsters.find(
    (m) =>
      m.name === participant.groupLabel ||
      m.name === participant.name ||
      (m.count > 1 && m.name === participant.name.replace(/ \d+$/, "")),
  );
  return match?.xp ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Stand-in stats for a monster planned by CR alone                           */
/* -------------------------------------------------------------------------- */

/**
 * Source: Dungeon Master's Guide (2014), chapter 9, table "Monster Statistics
 * by Challenge Rating": the middle of each CR's hit point range, and its
 * armour class. Used only when the DM plans "3 × CR 2" without a stat block,
 * so starting that fight gives each creature believable placeholder numbers
 * the DM can edit in the tracker.
 */
const TYPICAL_BY_CR: Record<string, { hp: number; ac: number }> = {
  "0": { hp: 4, ac: 13 },
  "1/8": { hp: 21, ac: 13 },
  "1/4": { hp: 43, ac: 13 },
  "1/2": { hp: 60, ac: 13 },
  "1": { hp: 78, ac: 13 },
  "2": { hp: 93, ac: 13 },
  "3": { hp: 108, ac: 13 },
  "4": { hp: 123, ac: 14 },
  "5": { hp: 138, ac: 15 },
  "6": { hp: 153, ac: 15 },
  "7": { hp: 168, ac: 15 },
  "8": { hp: 183, ac: 16 },
  "9": { hp: 198, ac: 16 },
  "10": { hp: 213, ac: 17 },
  "11": { hp: 228, ac: 17 },
  "12": { hp: 243, ac: 17 },
  "13": { hp: 258, ac: 18 },
  "14": { hp: 273, ac: 18 },
  "15": { hp: 288, ac: 18 },
  "16": { hp: 303, ac: 18 },
  "17": { hp: 318, ac: 19 },
  "18": { hp: 333, ac: 19 },
  "19": { hp: 348, ac: 19 },
  "20": { hp: 378, ac: 19 },
  "21": { hp: 423, ac: 19 },
  "22": { hp: 468, ac: 19 },
  "23": { hp: 513, ac: 19 },
  "24": { hp: 558, ac: 19 },
  "25": { hp: 603, ac: 19 },
  "26": { hp: 648, ac: 19 },
  "27": { hp: 693, ac: 19 },
  "28": { hp: 738, ac: 19 },
  "29": { hp: 783, ac: 19 },
  "30": { hp: 828, ac: 19 },
};

export function typicalStatsForCr(cr: string): { hp: number; ac: number } {
  return TYPICAL_BY_CR[cr.trim()] ?? { hp: 10, ac: 12 };
}

/** Dictionary key for a band's one-line verdict in the builder. */
export function verdictKey(d: Difficulty) {
  return `encounter.verdict.${d.toLowerCase()}` as
    | "encounter.verdict.trivial"
    | "encounter.verdict.easy"
    | "encounter.verdict.medium"
    | "encounter.verdict.hard"
    | "encounter.verdict.deadly";
}
