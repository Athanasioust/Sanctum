import { savedRolls } from "@/db/schema";
import { collectionHandlers } from "@/lib/crud";
import { savedRollCreateSchema, savedRollUpdateSchema } from "@/lib/validators";

export const { GET, POST } = collectionHandlers({
  table: savedRolls,
  idColumn: savedRolls.id,
  createSchema: savedRollCreateSchema,
  updateSchema: savedRollUpdateSchema,
  campaignColumn: savedRolls.campaignId,
  orderBy: { column: savedRolls.sortOrder, dir: "asc" },
});
