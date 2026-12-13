/**
 * Which combatants the players may know by name, and what to call the rest.
 *
 * A monster's name stays on the server until the DM reveals it. Hidden
 * creatures are given a letter in initiative order (a minion group shares
 * one), so players can still tell "Creature A" from "Creature B". With only
 * one hidden creature or group there is no letter at all and the screen says
 * "Unknown creature". No server or browser APIs here.
 */

type NameFields = {
  id: number;
  entityType: "character" | "npc" | null;
  groupId: string | null;
  nameRevealed: boolean;
};

/** Player characters are always known by name; everything else needs revealing. */
export function nameHiddenFromPlayers(p: Pick<NameFields, "entityType" | "nameRevealed">): boolean {
  return p.entityType !== "character" && !p.nameRevealed;
}

/** A, B, ... Z, then A2, B2, ... so the label never runs out. */
export function aliasLetter(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  const round = Math.floor(index / 26);
  return round === 0 ? letter : `${letter}${round + 1}`;
}

/**
 * The alias of every hidden combatant, by participant id: a letter, or null
 * when it is the only hidden creature (or group). Revealed combatants and
 * player characters are not in the map. `ordered` must be in turn order.
 */
export function hiddenNameAliases(ordered: NameFields[]): Map<number, string | null> {
  const units: number[][] = [];
  const unitOfGroup = new Map<string, number[]>();
  for (const p of ordered) {
    if (!nameHiddenFromPlayers(p)) continue;
    if (p.groupId) {
      const existing = unitOfGroup.get(p.groupId);
      if (existing) {
        existing.push(p.id);
        continue;
      }
      const unit = [p.id];
      unitOfGroup.set(p.groupId, unit);
      units.push(unit);
    } else {
      units.push([p.id]);
    }
  }
  const out = new Map<number, string | null>();
  units.forEach((ids, i) => {
    const alias = units.length > 1 ? aliasLetter(i) : null;
    for (const id of ids) out.set(id, alias);
  });
  return out;
}

/** The short label a hidden creature's map token carries instead of its name. */
export function hiddenTokenLabel(alias: string | null): string {
  return alias ?? "?";
}
