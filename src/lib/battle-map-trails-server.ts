import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { encounters } from "@/db/schema";
import type { TrailRound } from "@/lib/battle-map-trails";

/** The round a map's movement trails are tied to, from its linked encounter. */
export function trailRoundFor(encounterId: number | null): TrailRound | null {
  if (!encounterId) return null;
  const row = db
    .select({ id: encounters.id, round: encounters.roundNumber })
    .from(encounters)
    .where(eq(encounters.id, encounterId))
    .get();
  return row ? { encounterId: row.id, round: row.round } : null;
}
