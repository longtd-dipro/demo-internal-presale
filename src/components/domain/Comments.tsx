"use client";
import { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Input } from "antd";
import { ymdhm } from "@/lib/format";

type C = { c: { id: number; body: string; createdAt: string }; user: string | null };

/** レコード単位のコメント (t_Comment) */
export default function Comments({ type, id }: { type: string; id: number }) {
  const [rows, setRows] = useState<C[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch(`/api/comments?type=${type}&id=${id}`);
    if (r.ok) setRows(await r.json());
  }, [type, id]);
  useEffect(() => { load(); }, [load]);
  const post = async () => {
    if (!text.trim()) return;
    setBusy(true);
    await fetch("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, id, body: text }) });
    setText(""); setBusy(false); load();
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Input.TextArea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="コメントを入力 (関係者へ共有されます)" />
        <Button type="primary" loading={busy} onClick={post}>投稿</Button>
      </div>
      {rows.length === 0 && <div className="py-4 text-center text-sm text-mute">コメントはまだありません</div>}
      {rows.map((r) => (
        <div key={r.c.id} className="flex gap-2.5">
          <Avatar size="small" style={{ background: "#D9E4F3", color: "#1F5193" }}>{r.user?.slice(0, 1)}</Avatar>
          <div><div className="text-xs text-mute">{r.user} · {ymdhm(r.c.createdAt)}</div><div className="text-[14px] whitespace-pre-wrap">{r.c.body}</div></div>
        </div>
      ))}
    </div>
  );
}
