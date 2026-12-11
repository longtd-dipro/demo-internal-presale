import { desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAccess } from "@/lib/server/session";
import PaymentsClient from "./client";

/** SC42 支払データ作成 (検収 → 支払 → 全銀 → FBANK) */
export default async function PaymentsPage() {
  const user = await requireAccess("/payments");
  const [unpaid, payments] = await Promise.all([
    db.select({ vendorId: s.vendors.id, vendor: s.vendors.name, payMethod: s.vendors.payMethod, payDay: s.vendors.payDay, month: s.inspections.inspectMonth,
      count: sql<number>`count(*)`.mapWith(Number), amount: sql<number>`sum(${s.inspections.amount})`.mapWith(Number) })
      .from(s.inspections).innerJoin(s.purchaseOrders, eq(s.purchaseOrders.id, s.inspections.poId)).innerJoin(s.vendors, eq(s.vendors.id, s.purchaseOrders.vendorId))
      .where(sql`${s.inspections.status} = '検収済' and ${s.inspections.matchStatus} = '照合済' and ${isNull(s.inspections.paymentId)}`)
      .groupBy(s.vendors.id, s.vendors.name, s.vendors.payMethod, s.vendors.payDay, s.inspections.inspectMonth).orderBy(s.inspections.inspectMonth),
    db.select({ p: s.payments, vendor: s.vendors.name, bank: s.vendors.bankName, branch: s.vendors.branchName, accountNo: s.vendors.accountNo })
      .from(s.payments).innerJoin(s.vendors, eq(s.vendors.id, s.payments.vendorId)).orderBy(desc(s.payments.createdAt)),
  ]);
  return <PaymentsClient role={user.role} unpaid={unpaid} payments={payments.map((r) => ({ ...r.p, vendor: r.vendor, bank: `${r.bank ?? ""} ${r.branch ?? ""}`, accountNo: r.accountNo }))} />;
}
