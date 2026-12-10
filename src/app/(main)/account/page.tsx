"use client";
import { Button, Card, Form, Input } from "antd";
import { PageHeader } from "@/components/ui";
import { useApi } from "@/components/useApi";

export default function AccountPage() {
  const { call, loading } = useApi();
  const [form] = Form.useForm();
  return (
    <>
      <PageHeader title="パスワード変更" desc="全ユーザーが自分のパスワードを変更できます" />
      <Card className="max-w-[480px]">
        <Form form={form} layout="vertical" onFinish={async (v) => { if (await call("POST", "/api/auth/password", v, { success: "パスワードを変更しました", refresh: false })) form.resetFields(); }}>
          <Form.Item label="現在のパスワード" name="current" rules={[{ required: true }]}><Input.Password /></Form.Item>
          <Form.Item label="新しいパスワード" name="next" rules={[{ required: true }, { min: 8, message: "8文字以上で入力してください" }]}><Input.Password /></Form.Item>
          <Form.Item label="新しいパスワード (確認)" name="confirm" dependencies={["next"]}
            rules={[{ required: true }, ({ getFieldValue }) => ({ validator: (_, v) => (v === getFieldValue("next") ? Promise.resolve() : Promise.reject(new Error("パスワードが一致しません"))) })]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={loading}>変更する</Button>
        </Form>
      </Card>
    </>
  );
}
