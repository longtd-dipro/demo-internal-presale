import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/server/session";
import { approvalList, options } from "@/lib/server/queries";
import { docKind } from "@/lib/doc-kinds";
import DocsClient from "./client";

/** 汎用帳票 一覧・登録・詳細 (注文書・法40条帳簿・品質記録・伝票・依頼書 など) */
export default async function DocsPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ id?: string; new?: string; vendor?: string }> }) {
  const user = await requireUser();
  const { kind } = await params;
  const sp = await searchParams;
  const k = docKind(kind);
  if (!k) notFound();
  const [rows, opts, apr] = await Promise.all([
    db.select({ d: s.documents, orderName: s.orders.name, orderCode: s.orders.code, vendorName: s.vendors.name, creator: s.employees.name }).from(s.documents)
      .leftJoin(s.orders, eq(s.orders.id, s.documents.orderId)).leftJoin(s.vendors, eq(s.vendors.id, s.documents.vendorId)).leftJoin(s.employees, eq(s.employees.id, s.documents.createdBy))
      .where(eq(s.documents.kind, kind)).orderBy(desc(s.documents.createdAt)),
    options(),
    k.approval ? approvalList({}) : Promise.resolve([]),
  ]);
  return (
    <DocsClient kindKey={kind} userId={user.id} opts={opts} openId={sp.id ? Number(sp.id) : undefined} openNew={sp.new === "1"} presetVendor={sp.vendor ? Number(sp.vendor) : undefined}
      rows={rows.map((r) => ({ ...r.d, orderName: r.orderName, orderCode: r.orderCode, vendorName: r.vendorName, creator: r.creator,
        approval: apr.filter((a) => a.targetType === "document" && a.targetId === r.d.id)[0] ?? null }))} />
  );
}
