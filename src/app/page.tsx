import { redirect } from "next/navigation";
import { getSession } from "@/lib/server/session";
import { homeOf } from "@/lib/permissions";

export default async function Home() {
  const u = await getSession();
  redirect(u ? homeOf(u.role) : "/login");
}
