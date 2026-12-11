"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, Divider, Form, Input, Modal, Select } from "antd";
import { LockOutlined, SafetyCertificateOutlined, UserOutlined } from "@ant-design/icons";
import { LOGO_FULL, LOGO_FULL_W } from "@/components/logos";
import { useI18n } from "@/i18n/I18n";
import { LANGS } from "@/i18n/translate";

const DEMO = [
  { value: "CK10234", label: "山田 太郎 — 営業部 課長" },
  { value: "CK10301", label: "佐藤 美咲 — 営業部 SOL営業課" },
  { value: "CK20115", label: "高橋 修 — 技術部 課長 (承認者)" },
  { value: "CK20208", label: "中村 健 — 技術部 設計課" },
  { value: "CK30102", label: "田中 恵 — 総務部 課長" },
  { value: "CK30211", label: "小林 誠 — 総務部 業務課" },
  { value: "CK90001", label: "千代田 一郎 — 役員" },
  { value: "CK00001", label: "システム管理者" },
];

export default function LoginPage() {
  const router = useRouter();
  const { lang, setLang } = useI18n();
  const [form] = Form.useForm();
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pw, setPw] = useState(false);
  const [pwDone, setPwDone] = useState(false);
  const [pwForm] = Form.useForm();

  const submit = async (v: { loginId: string; password: string }) => {
    setLoading(true); setErr(null);
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) return setErr(data.error);
    if (typeof window !== "undefined") localStorage.setItem("koji_login_id", v.loginId);
    router.replace(data.home);
    router.refresh();
  };

  return (
    <div className="grid min-h-screen grid-cols-1 md:grid-cols-2">
      <div className="login-gradient relative hidden flex-col overflow-hidden p-14 text-white md:flex">
        <div className="flex items-center gap-4">
          <div className="border-r border-white/30 pr-[18px] leading-[0] [&_svg]:h-12 [&_svg]:w-auto" dangerouslySetInnerHTML={{ __html: LOGO_FULL_W }} />
          <div>
            <b className="text-[19px]">千代田計装株式会社</b>
            <div className="text-[14px] opacity-75">Chiyoda Keiso Co., Ltd.</div>
          </div>
        </div>
        <h2 className="mt-auto text-[34px] leading-snug font-bold">見積から入金まで、<br />ひとつのシステムで。</h2>
        <p className="mt-3 text-[15.5px] leading-loose opacity-80">商談・見積・受注・実行予算・発注・出面・検収・請求・支払を<br />全部門で共有する基幹システムです。</p>
        <p className="mt-8 text-sm opacity-60">© Chiyoda Keiso Co., Ltd.　Ver. 0.1.0 (プロトタイプ)</p>
        <div className="pointer-events-none absolute -right-40 -bottom-40 h-[480px] w-[480px] rounded-full border-[60px] border-white/5" />
      </div>
      <div className="relative flex items-center justify-center bg-white p-6">
        <div className="notr absolute top-[22px] right-[26px] flex overflow-hidden rounded-md border border-line">
          {LANGS.map((l) => <button key={l.code} onClick={() => l.code !== lang && setLang(l.code)} className={`px-3 py-1.5 text-sm font-bold ${lang === l.code ? "brand-gradient text-white" : "bg-white text-sub"}`}>{l.code.toUpperCase()}</button>)}
        </div>
        <div className="w-[360px]">
          <div className="mb-[26px] leading-[0] [&_svg]:h-10 [&_svg]:w-auto" dangerouslySetInnerHTML={{ __html: LOGO_FULL }} />
          <h1 className="mb-1.5 text-[25px] font-bold">ログイン</h1>
          <div className="mb-6 text-mute">社員IDとパスワードを入力してください</div>
          <Button block size="large" icon={<SafetyCertificateOutlined />} onClick={() => setErr("OneGate (SSO) 連携は本番環境で有効になります。プロトタイプでは ID/パスワードでログインしてください。")}>
            OneGate (SSO) でログイン
          </Button>
          <Divider plain className="!text-sm !text-mute">または</Divider>
          <Form form={form} layout="vertical" onFinish={submit} initialValues={{ loginId: "CK10234", password: "password", save: true }}>
            <Form.Item label="ログインID" name="loginId" rules={[{ required: true, message: "ログインIDを入力してください" }]}>
              <Input size="large" prefix={<UserOutlined />} autoComplete="username" />
            </Form.Item>
            <Form.Item label="パスワード" name="password" rules={[{ required: true, message: "パスワードを入力してください" }]}>
              <Input.Password size="large" prefix={<LockOutlined />} autoComplete="current-password" />
            </Form.Item>
            <div className="!-mt-2 !mb-3 flex items-center justify-between">
              <Form.Item name="save" valuePropName="checked" noStyle><Checkbox>ログインIDを保存する</Checkbox></Form.Item>
              <a onClick={() => setPw(true)}>パスワードをお忘れの方</a>
            </div>
            {err && <Alert type="error" showIcon title={err} className="!mb-3" />}
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>ログイン</Button>
          </Form>
          <div className="mt-6 rounded-md border-l-[3px] border-g2 bg-info-bg px-3 py-2 text-sm text-sub">
            <div className="mb-1.5 font-medium">デモユーザー (パスワード: password)</div>
            <Select size="small" className="w-full" options={DEMO} placeholder="ユーザーを選択" onChange={(v) => form.setFieldsValue({ loginId: v, password: "password" })} />
            <div className="mt-1.5">5回連続で認証に失敗するとアカウントがロックされます。</div>
          </div>
        </div>
      </div>
      <Modal open={pw} title="パスワード再発行リクエスト" okText={pwDone ? "閉じる" : "送信"} cancelButtonProps={{ style: pwDone ? { display: "none" } : undefined }} onCancel={() => { setPw(false); setPwDone(false); }}
        onOk={async () => {
          if (pwDone) { setPw(false); setPwDone(false); return; }
          const v = await pwForm.validateFields();
          const r = await fetch("/api/auth/password-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
          if (r.ok) setPwDone(true);
        }}>
        {pwDone ? <Alert type="success" showIcon title="管理者 (パスワード発行権限者) へリクエストを送信しました。" description="再発行されたパスワードは管理者から連絡があります。" /> : (
          <Form form={pwForm} layout="vertical" initialValues={{ loginId: form.getFieldValue("loginId") }}>
            <Form.Item name="loginId" label="ログインID" rules={[{ required: true, message: "ログインIDを入力してください" }]}><Input /></Form.Item>
            <Form.Item name="message" label="連絡事項 (任意)"><Input.TextArea rows={3} /></Form.Item>
          </Form>
        )}
      </Modal>
    </div>
  );
}
