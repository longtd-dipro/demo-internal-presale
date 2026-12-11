import { z } from "zod";
import { body, idOf, route } from "@/lib/server/api";
import { actApproval, cancelApproval } from "@/lib/server/approval";

const Body = z.object({ action: z.enum(["approve", "reject", "withdraw", "recall"]), comment: z.string().max(500).optional() });

/** 承認 / 差戻し */
export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const v = await body(req, Body);
  if (v.action === "withdraw" || v.action === "recall") return cancelApproval(user, idOf(params.id), v.action);
  return actApproval(user, idOf(params.id), v.action, v.comment);
});
