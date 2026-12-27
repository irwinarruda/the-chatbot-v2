import { z } from "zod";

const GateStatusSchema = z.enum(["pass", "fail"]);

export const GateResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  measured: z.string(),
  limit: z.string(),
  used: z.string().optional(),
  change: z.string().optional(),
  status: GateStatusSchema,
  protects: z.string(),
  diagnosis: z.string().optional(),
});

export type GateStatus = z.infer<typeof GateStatusSchema>;
export type GateResult = z.infer<typeof GateResultSchema>;
