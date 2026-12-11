import { requireUser } from "@/lib/server/session";
import { approvalList, myApprovals } from "@/lib/server/queries";
import ApprovalsClient from "./client";

/** SC105 承認 */
export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ tab?: string; id?: string; type?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [todo, mine, all] = await Promise.all([myApprovals(user), approvalList({ applicantId: user.id }), approvalList({ limit: 300 })]);
  return <ApprovalsClient todo={todo} mine={mine} all={all} tab={sp.tab} type={sp.type} openId={sp.id ? Number(sp.id) : undefined} userId={user.id} role={user.role} />;
}
