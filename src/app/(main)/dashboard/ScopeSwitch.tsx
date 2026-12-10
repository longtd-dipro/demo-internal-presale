"use client";
import { Segmented } from "antd";
import { useRouter } from "next/navigation";

export default function ScopeSwitch({ all }: { all: boolean }) {
  const router = useRouter();
  return <Segmented value={all ? "all" : "mine"} options={[{ label: "自分の担当", value: "mine" }, { label: "部署全体", value: "all" }]} onChange={(v) => router.push(`/dashboard?scope=${v}`)} />;
}
