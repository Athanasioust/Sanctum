import { eq } from "drizzle-orm";
import { db } from "@/db";
import { battleMaps, type BattleMap } from "@/db/schema";
import { ApiError, apiRoute, json, parseBody, readJson, requireId } from "@/lib/api";
import { recordTokenMoves } from "@/lib/battle-map-trails";
import { trailRoundFor } from "@/lib/battle-map-trails-server";
import { itemHandlers } from "@/lib/crud";
import { battleMapCreateSchema, battleMapUpdateSchema } from "@/lib/validators";

export const { GET, DELETE } = itemHandlers({
  table: battleMaps,
  idColumn: battleMaps.id,
  createSchema: battleMapCreateSchema,
  updateSchema: battleMapUpdateSchema,
});

/**
 * A partial update, like the CRUD factory's (only keys the client sent are
 * written), plus movement trails: when the tokens change, where each one
 * moved is recorded for the current round of the linked encounter.
 */
export const PATCH = apiRoute<{ id: string }>(async (req, { params }) => {
  const id = requireId((await params).id);
  const raw = await readJson(req);
  const data = parseBody(battleMapUpdateSchema, raw) as Record<string, unknown>;
  const present = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const patch = Object.fromEntries(Object.entries(data).filter(([key]) => key in present));

  const row = db.transaction((tx) => {
    const [current] = tx.select().from(battleMaps).where(eq(battleMaps.id, id)).all();
    if (!current) return null;
    if (Object.keys(patch).length === 0) return current;

    if ("tokens" in patch && patch.movementTrails === undefined) {
      const encounterId =
        "encounterId" in patch ? (patch.encounterId as number | null) : current.encounterId;
      patch.movementTrails = recordTokenMoves(
        current.movementTrails,
        current.tokens,
        patch.tokens as BattleMap["tokens"],
        trailRoundFor(encounterId),
      );
    }
    const [updated] = tx
      .update(battleMaps)
      .set(patch as never)
      .where(eq(battleMaps.id, id))
      .returning()
      .all();
    return updated;
  });
  if (!row) throw new ApiError("err.notFound", 404);
  return json(row);
});
