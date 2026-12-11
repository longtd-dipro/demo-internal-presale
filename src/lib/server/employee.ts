import "server-only";
import { z } from "zod";
import { ROLES } from "@/lib/permissions";

export const EmpBody = z.object({
  code: z.string().trim().min(1).max(20).transform((v) => v.toUpperCase()), name: z.string().trim().min(1).max(100), kana: z.string().max(100).nullish(),
  departmentId: z.number().int().positive().nullish(), position: z.string().max(50).nullish(), role: z.enum(Object.keys(ROLES) as [string, ...string[]]),
  email: z.string().max(200).nullish(), wageRank: z.string().max(10).nullish(),
});

