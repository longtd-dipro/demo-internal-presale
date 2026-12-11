import "server-only";
import { z } from "zod";
import type { PgTable } from "drizzle-orm/pg-core";
import { schema as s } from "@/db";
import { EDIT_MASTER, type Role } from "@/lib/permissions";

const str = (max = 200) => z.string().trim().max(max).nullish().transform((v) => (v === "" ? null : v));
const req = (max = 200) => z.string().trim().min(1).max(max);
const int = z.coerce.number().int().nullish();
const money = z.coerce.number().int().min(0).default(0);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish();
const fk = z.coerce.number().int().positive().nullish();

type Entity = {
  table: PgTable & { id: unknown };
  label: string;
  schema: z.ZodObject;
  writeRoles?: Role[]; // 未定義 = 全員
  deleteRoles?: Role[];
  codePrefix?: { prefix: string; table: "deals" | "design_requests" };
};

const ALL_BUT_VIEW: Role[] = ["admin", "sales_mgr", "sales", "ss", "tech_mgr", "tech", "ga_mgr", "ga", "ops"];

export const ENTITIES: Record<string, Entity> = {
  buildings: {
    table: s.buildings, label: "建物台帳",
    schema: z.object({
      code: req(20), name: req(), address: str(300), use: str(50), area: str(50), floors: str(50), builtYear: int,
      ownerId: fk, staffId: fk, maintContract: z.boolean().default(false), nextMaint: str(100), equipment: str(2000), note: str(2000),
    }),
    writeRoles: ["admin", "sales_mgr", "sales", "ss", "tech_mgr"], deleteRoles: ["admin", "sales_mgr"],
  },
  deals: {
    table: s.deals, label: "商談",
    schema: z.object({
      name: req(), kind: req(20), stage: req(20), rank: req(2), buildingId: fk, customerId: fk, staffId: fk, departmentId: fk,
      amountList: money, amountNet: money, amountCost: money, startDate: day, targetDate: day, salesMonth: str(7), keyman: str(200), note: str(2000),
    }),
    writeRoles: ["admin", "sales_mgr", "sales", "ss"], deleteRoles: ["admin", "sales_mgr"], codePrefix: { prefix: "D", table: "deals" },
  },
  vendors: {
    table: s.vendors, label: "取引先",
    schema: z.object({
      code: req(20), name: req(), kana: str(), kind: req(20), status: req(20), zip: str(10), address: str(300), tel: str(30), contact: str(100),
      closingDay: str(20), payDay: str(20), payMethod: str(20), bankCode: str(4), bankName: str(100), branchCode: str(3), branchName: str(100),
      accountType: str(10), accountNo: str(10), accountName: str(100), creditLimit: money, creditRank: str(5), btob: z.boolean().default(false), note: str(2000),
      salesType: str(20), nda: z.enum(["確認済", "要確認"]).default("要確認"), antisocial: z.enum(["未確認", "確認済", "要確認"]).default("未確認"), creditReview: str(2000),
    }),
    writeRoles: ALL_BUT_VIEW, deleteRoles: EDIT_MASTER,
  },
  masters: {
    table: s.masterItems, label: "マスタ",
    schema: z.object({ category: req(30), code: req(30), name: req(), extra: z.record(z.string(), z.union([z.string(), z.number()])).default({}), sortOrder: z.coerce.number().int().default(0), active: z.boolean().default(true) }),
    writeRoles: EDIT_MASTER, deleteRoles: EDIT_MASTER,
  },
  inventory: {
    table: s.inventoryItems, label: "在庫品目",
    schema: z.object({ code: req(30), name: req(), maker: str(100), category: req(20), unit: req(10), location: req(50), unitPrice: money, minQty: z.coerce.number().int().min(0).default(0) }),
    writeRoles: ["admin", "ga_mgr", "ga", "ops", "tech_mgr", "tech"], deleteRoles: EDIT_MASTER,
  },
  meetings: {
    table: s.meetings, label: "会議",
    schema: z.object({ orderId: z.coerce.number().int().positive(), kind: req(30), planDate: day, heldDate: day, status: req(20), attendees: str(300), minutes: str(5000) }),
  },
  bulletins: {
    table: s.bulletins, label: "掲示板",
    schema: z.object({ title: req(), body: str(5000), important: z.boolean().default(false), postedBy: str(50) }),
    writeRoles: ["admin", "ga_mgr", "ga", "sales_mgr", "tech_mgr", "exec"],
  },
  designs: {
    table: s.designRequests, label: "設計依頼",
    schema: z.object({ dealId: fk, title: req(), requesterId: fk, assigneeId: fk, requestDate: z.string(), dueDate: day, status: z.enum(["依頼中", "受付", "作成中", "確認待ち", "完了"]), content: str(5000), result: str(5000), nasPath: str(300) }),
    codePrefix: { prefix: "DR", table: "design_requests" },
  },
};
