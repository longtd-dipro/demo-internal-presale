import { z } from "zod";
import { body, idOf, route } from "@/lib/server/api";
import { actApproval } from "@/lib/server/approval";

const Body = z.object({ action: z.enum(["approve", "reject"]), comment: z.string().max(500).optional() });

/** 承認 / 差戻し */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const v = await body(req, Body);
  return actApproval(user, idOf(params.id), v.action, v.comment);
});
