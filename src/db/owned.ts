import { and, eq, inArray, notInArray, or } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";

/**
 * The tables whose rows belong to a character or an NPC through a polymorphic
 * `ownerId` + `ownerType` pair. No foreign key can cover that, so the database
 * never cascades into them: whoever deletes an owner has to delete these rows
 * too. Listed once, here, for every delete path and for the startup cleanup.
 */
export const OWNED_TABLES = [schema.spells, schema.spellSlots, schema.inventoryItems] as const;

export type OwnerType = "character" | "npc";

/** The database, or a transaction on it. */
type Executor = BaseSQLiteDatabase<"sync", unknown, typeof schema>;

/** Delete everything owned by these characters or NPCs. Call it in the owner's transaction. */
export function deleteOwned(tx: Executor, ownerType: OwnerType, ownerIds: number[]): void {
  for (const table of OWNED_TABLES) {
    tx.delete(table)
      .where(and(inArray(table.ownerId, ownerIds), eq(table.ownerType, ownerType)))
      .run();
  }
}

/** Delete everything owned by any character or NPC of a campaign. */
export function deleteOwnedByCampaign(tx: Executor, campaignId: number): void {
  const { characters, npcs } = schema;
  const characterIds = tx
    .select({ id: characters.id })
    .from(characters)
    .where(eq(characters.campaignId, campaignId));
  const npcIds = tx.select({ id: npcs.id }).from(npcs).where(eq(npcs.campaignId, campaignId));
  for (const table of OWNED_TABLES) {
    tx.delete(table)
      .where(
        or(
          and(eq(table.ownerType, "character"), inArray(table.ownerId, characterIds)),
          and(eq(table.ownerType, "npc"), inArray(table.ownerId, npcIds)),
        ),
      )
      .run();
  }
}

/** Delete owned rows whose character or NPC no longer exists. Returns how many went. */
export function deleteOrphans(tx: Executor): number {
  const characterIds = tx.select({ id: schema.characters.id }).from(schema.characters);
  const npcIds = tx.select({ id: schema.npcs.id }).from(schema.npcs);
  let removed = 0;
  for (const table of OWNED_TABLES) {
    removed += tx
      .delete(table)
      .where(
        or(
          and(eq(table.ownerType, "character"), notInArray(table.ownerId, characterIds)),
          and(eq(table.ownerType, "npc"), notInArray(table.ownerId, npcIds)),
        ),
      )
      .returning({ id: table.id })
      .all().length;
  }
  return removed;
}
