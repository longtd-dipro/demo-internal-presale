import "server-only";
import { cookies } from "next/headers";
import type { Lang } from "./translate";

export const LANG_COOKIE = "koji_lang";
export async function getLang(): Promise<Lang> {
  return (await cookies()).get(LANG_COOKIE)?.value === "vi" ? "vi" : "ja";
}
