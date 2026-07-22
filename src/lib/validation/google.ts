import { z } from "zod";

export const selectPropertySchema = z.object({
  propertyId: z.uuid(),
});
