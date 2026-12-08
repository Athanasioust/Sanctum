import { savedRolls } from "@/db/schema";
import { itemHandlers } from "@/lib/crud";
import { savedRollCreateSchema, savedRollUpdateSchema } from "@/lib/validators";

export const { GET, PATCH, DELETE } = itemHandlers({
  table: savedRolls,
  idColumn: savedRolls.id,
  createSchema: savedRollCreateSchema,
  updateSchema: savedRollUpdateSchema,
});
