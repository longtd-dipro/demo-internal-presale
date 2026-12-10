"use client";
import { useState } from "react";
import { Button } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import FormModal from "@/components/FormModal";
import { useApi } from "@/components/useApi";

export default function BoardPost() {
  const [open, setOpen] = useState(false);
  const { call, loading } = useApi();
  return (
    <>
      <Button size="small" icon={<PlusOutlined />} onClick={() => setOpen(true)}>投稿</Button>
      <FormModal open={open} title="掲示板に投稿" loading={loading} onCancel={() => setOpen(false)} initial={{ postedBy: "総務部", important: false }}
        fields={[{ name: "title", label: "タイトル", required: true, span: 24 }, { name: "body", label: "本文", type: "textarea", span: 24 }, { name: "postedBy", label: "発信部署" }, { name: "important", label: "重要", type: "switch" }]}
        onSubmit={async (v) => { if (await call("POST", "/api/crud/bulletins", v, { success: "投稿しました" })) setOpen(false); }} />
    </>
  );
}
