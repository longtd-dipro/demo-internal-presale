import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, body, route } from "@/lib/server/api";

/** コメント (レコード単位) */
export const GET = route(async ({ req }) => {
  const u = new URL(req.url);
  const type = u.searchParams.get("type"), id = Number(u.searchParams.get("id"));
  if (!type || !id) throw new ApiError(400, "type と id を指定してください");
  return db.select({ c: s.comments, user: s.employees.name }).from(s.comments).leftJoin(s.employees, eq(s.employees.id, s.comments.userId))
    .where(and(eq(s.comments.targetType, type), eq(s.comments.targetId, id))).orderBy(desc(s.comments.createdAt));
});

const Body = z.object({ type: z.string().min(1).max(30), id: z.number().int().positive(), body: z.string().trim().min(1).max(2000) });
export const POST = route(async ({ req, user }) => {
  const v = await body(req, Body);
  const [row] = await db.insert(s.comments).values({ targetType: v.type, targetId: v.id, userId: user.id, body: v.body }).returning();
  return row;
});
