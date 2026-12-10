"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dayjs from "dayjs";
import { PageHeader } from "@/components/ui";
import { useApi } from "@/components/useApi";
import { LOGO_FULL } from "@/components/logos";
import { TARGET_LABEL, type TargetType } from "@/lib/approval-routes";
import { useT } from "@/i18n/I18n";

type Order = { id: number; code: string; name: string; building: string | null; startDate: string | null; endDate: string | null; completion: string; status: string; workers: string[] };
type Att = { id: number; orderId: number; workDate: string; hours: number; overtime: number; status: string };
type Apr = { id: number; targetType: string; title: string; summary: string | null; applicant: string; status: string; steps: { seq: number; label: string }[]; currentStep: number };

const AC = ["#1F5193", "#017B92", "#E0893F", "#6B4BB8", "#1E8E5A", "#C2416B"];
const W = ["月", "火", "水", "木", "金", "土", "日"];
/** アバターの頭文字: 日本語は姓の先頭2文字、ベトナム語表示ではローマ字の頭文字 */
const ini = (n: string) => (/[\u3040-\u30ff\u4e00-\u9fff]/.test(n) ? n.split(" ")[0].slice(0, 2) : n.split(" ").map((w) => w.charAt(0)).join("").slice(0, 2).toUpperCase());
const Phone = ({ children, nav, sc, cap, sel }: { children: React.ReactNode; nav?: number; sc: number; cap: string; sel?: boolean }) => (
  <div className={`ph2 ${sel ? "sel" : ""}`} id={`sc${sc}`}>
    <div className="iph"><div className="iscr">
      <div className="isl" /><div className="isb"><span>9:41</span><i>▂▄▆ ◔ ▮</i></div>
      {children}
      {nav !== undefined && <BottomNav on={nav} />}
    </div></div>
    <div className="cap"><b>SC{sc}</b>{cap}</div>
  </div>
);
function BottomNav({ on }: { on: number }) {
  const router = useRouter();
  const items: [string, string, number][] = [["⌂", "ホーム", 155], ["◷", "出面", 156], ["✓", "承認", 157], ["◉", "マイページ", 154]];
  return (
    <div className="bb">
      {items.map(([ic, lb, sc], i) => (i === on
        ? <span key={lb} className="on"><i>{ic}</i>{lb}</span>
        : <span key={lb} title={lb} onClick={() => router.replace(`/mobile?sc=${sc}`, { scroll: false })}>{ic}</span>))}
    </div>
  );
}

export default function MobileClient({ sc, user, orders, days, attendance, defaultOrderId, approvals }: {
  sc?: number; user: { name: string; code: string }; orders: Order[]; days: string[]; attendance: Att[]; defaultOrderId?: number; approvals: Apr[];
}) {
  useEffect(() => { if (sc) document.getElementById(`sc${sc}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [sc]);
  return (
    <>
      <PageHeader title="iPhone 画面（松プランのみ）" sc="SC154-157" desc="現場担当・承認者向け 4画面：ログイン／メニュー／出面入力／承認。承認依頼は LINE WORKS でプッシュ通知" />
      <div className="mphones"><div className="phones">
        <LoginPhone sel={sc === 154} code={user.code} />
        <MenuPhone sel={sc === 155} user={user} orders={orders} />
        <AttendancePhone sel={sc === 156} orders={orders} days={days} attendance={attendance} defaultOrderId={defaultOrderId} />
        <ApprovalPhone sel={sc === 157} approvals={approvals} />
      </div></div>
    </>
  );
}

/* SC154 ログイン */
function LoginPhone({ sel, code }: { sel: boolean; code: string }) {
  const router = useRouter();
  return (
    <Phone sc={154} cap="ログイン" sel={sel}>
      <div className="ibody" style={{ padding: "24px 22px 0", gap: 14 }}>
        <div style={{ lineHeight: 0, marginTop: 18 }} className="[&_svg]:h-[38px] [&_svg]:w-auto" dangerouslySetInnerHTML={{ __html: LOGO_FULL }} />
        <div className="ai" style={{ marginTop: 10 }}><span className="sp">✦</span><span className="sp2">✦</span><b>おかえりなさい</b><p>社員IDでログインしてください</p></div>
        <div className="lin2"><span>👤</span>{code}</div>
        <div className="lin2"><span>🔒</span>••••••••<span style={{ marginLeft: "auto" }}>◌</span></div>
        <div style={{ textAlign: "right", fontSize: 14, marginTop: -4 }}><a>パスワードをお忘れの方</a></div>
        <button className="big2" onClick={() => router.replace("/mobile?sc=155", { scroll: false })}>ログイン</button>
        <button className="big2 w">🔐 OneGate でログイン</button>
        <div style={{ marginTop: "auto", marginBottom: 26, textAlign: "center" }}>
          <div className="cb" style={{ width: 54, height: 54, margin: "0 auto", fontSize: 22, color: "#1F5193" }}>◎</div>
          <div style={{ fontSize: 14, color: "#7A8597", marginTop: 6 }}>Face ID でログイン</div>
        </div>
      </div>
    </Phone>
  );
}

/* SC155 メニュー (ホーム) */
function MenuPhone({ sel, user, orders }: { sel: boolean; user: { name: string }; orders: Order[] }) {
  const router = useRouter();
  const t = useT();
  const [f, setF] = useState("進行中");
  const [open, setOpen] = useState<number | null>(null);
  const today = dayjs();
  const list = orders.filter((o) => f === "進行中" ? o.completion === "未成" && (!o.startDate || !dayjs(o.startDate).isAfter(today))
    : f === "着工予定" ? o.completion === "未成" && o.startDate && dayjs(o.startDate).isAfter(today)
    : f === "竣工済" ? o.completion === "完成" : o.status === "差戻し");
  const first = open ?? list[0]?.id;
  return (
    <Phone sc={155} cap="メニュー（ホーム）" nav={0} sel={sel}>
      <div className="ibody" style={{ overflowY: "auto", paddingBottom: 12 }}>
        <div className="gr">
          <span className="ini notr" style={{ background: "#1F5193" }}>{ini(t(user.name))}</span>
          <div style={{ flex: 1 }}><div className="t1">こんにちは、{user.name.split(" ")[0]}さん</div><div className="t2">今日も安全作業でいきましょう</div></div>
          <div className="cb" onClick={() => router.replace("/mobile?sc=157", { scroll: false })}>🔔<i className="dt" /></div>
        </div>
        <div className="ai"><span className="sp">✦</span><span className="sp2">✦</span><b>AIアシスタント</b><p>注文書・領収書を撮影するだけで、AI-OCR が自動で入力します。</p><span className="go">今すぐ使う<i>›</i></span></div>
        <div className="fc">{["進行中", "着工予定", "竣工済", "中止"].map((x) => <span key={x} className={f === x ? "on" : ""} onClick={() => { setF(x); setOpen(null); }}>{x}</span>)}</div>
        {list.length === 0 && <div className="mc g"><div className="tt">該当する工事はありません</div></div>}
        {list.map((o) => o.id === first ? (
          <div key={o.id} className="mc" onClick={() => router.push(`/orders/${o.id}`)} style={{ cursor: "pointer" }}>
            <div className="tp"><span className="room">{o.code}</span><span style={{ fontSize: 15, color: "#5B6576" }}>⌃</span></div>
            <div className="tt">{o.building ?? o.name}<br /><span style={{ fontSize: 14, fontWeight: 500, color: "#4D596B" }}>{o.building ? o.name.replace(o.building, "").trim() : ""}</span></div>
            {o.endDate && <span className="tg2">{dayjs(o.endDate).isAfter(today) ? `竣工まで ${dayjs(o.endDate).diff(today, "day")}日` : `竣工 ${dayjs(o.endDate).format("M/D")}`}</span>}
            <span className="tg2">◷ 08:00</span>
            <div className="ft">
              <div className="avs">
                {o.workers.slice(0, 3).map((w, i) => <span key={w} className="ini notr" style={{ background: AC[(i + 1) % AC.length] }}>{ini(t(w)).slice(0, /[a-z]/i.test(t(w)) ? 2 : 1)}</span>)}
                {o.workers.length > 3 && <span className="more">+{o.workers.length - 3}</span>}
              </div>
              <div className="gc" onClick={(e) => { e.stopPropagation(); router.replace("/mobile?sc=156", { scroll: false }); }}>⏱</div>
            </div>
          </div>
        ) : (
          <div key={o.id} className="mc g" onClick={() => setOpen(o.id)} style={{ cursor: "pointer" }}>
            <div className="tp"><span className="room">{o.code}</span><span style={{ fontSize: 15, color: "#5B6576" }}>⌄</span></div>
            <div className="tt">{o.name}</div>
          </div>
        ))}
      </div>
    </Phone>
  );
}

/* SC156 出面入力 */
function AttendancePhone({ sel, orders, days, attendance, defaultOrderId }: { sel: boolean; orders: Order[]; days: string[]; attendance: Att[]; defaultOrderId?: number }) {
  const { call, loading } = useApi();
  const todayStr = dayjs().format("YYYY-MM-DD");
  const [day, setDay] = useState(days.includes(todayStr) ? todayStr : days[0]);
  const [mode, setMode] = useState<"site" | "office">("site");
  const open = orders.filter((o) => o.completion === "未成");
  const [orderId, setOrderId] = useState<number | undefined>(defaultOrderId);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("17:30");
  const [rest, setRest] = useState(1);
  const order = orders.find((o) => o.id === orderId);
  const worked = Math.max(0, dayjs(`2000-01-01 ${end}`).diff(dayjs(`2000-01-01 ${start}`), "minute") / 60 - rest);
  const hours = Math.min(8, worked), ot = Math.max(0, +(worked - 8).toFixed(2));
  const week = attendance.reduce((a, x) => a + x.hours + x.overtime, 0);
  const has = (d: string) => attendance.some((a) => a.workDate === d);
  const locked = attendance.some((a) => a.workDate === day && a.orderId === orderId && a.status !== "下書き");
  const md = useMemo(() => [dayjs(days[0]).format("M/D"), dayjs(days[6]).format("M/D")], [days]);

  const submit = async () => {
    if (!orderId) return;
    const saved = await call("PUT", "/api/attendance", { cells: [{ orderId, workDate: day, hours, overtime: ot }] }, { refresh: false });
    if (!saved) return;
    const res = await fetch(`/api/attendance-ids?date=${day}&orderId=${orderId}`).then((r) => r.json()).catch(() => null);
    await call("POST", "/api/submit", { type: "attendance", ids: res?.ids ?? [] }, { success: "出面を登録し承認申請しました" });
  };

  return (
    <Phone sc={156} cap="出面入力" nav={1} sel={sel}>
      <div className="ibody" style={{ gap: 8, paddingTop: 4 }}>
        <div className="hd"><div className="cb">‹</div><b>出面入力</b><div className="cb" style={{ fontSize: 14 }}>週</div></div>
        <div className="wk" style={{ padding: "8px 10px 10px" }}>
          <div className="wh"><span>今週 <small>{md[0]}〜{md[1]}</small></span><small>週計 <b style={{ color: "#1F5193" }}>{(week / 8).toFixed(1)}人工</b></small></div>
          <div className="dd">
            {days.map((d, i) => (
              <div key={d} onClick={() => setDay(d)} style={{ cursor: "pointer" }}>{W[i]}
                <span className={`dn ${d === day ? "on" : has(d) ? "ok" : i >= 5 ? "x" : ""}`}>{dayjs(d).date()}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="tb3"><span className={mode === "site" ? "on" : ""} onClick={() => setMode("site")}>現場（工数）</span><span className={mode === "office" ? "on" : ""} onClick={() => setMode("office")}>社内（時間）</span></div>
        <div className="mc" style={{ padding: "11px 14px" }}>
          <div className="tp"><span className="room">{order?.code ?? "—"}</span>
            <label style={{ position: "relative", fontSize: 14, color: "#1F5193", fontWeight: 700, cursor: "pointer" }}>変更 ›
              <select value={orderId} onChange={(e) => setOrderId(Number(e.target.value))} style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}>
                {open.map((o) => <option key={o.id} value={o.id}>{o.code} {o.name}</option>)}
              </select>
            </label>
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6 }}>{order?.building ?? order?.name}</div>
          <div style={{ fontSize: 14, color: "#4D596B" }}>職種：計装工 ・ 日勤</div>
          <div style={{ fontSize: 14, color: "#4D596B", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>作業：{order?.name}</div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, textAlign: "center" }}>
          <div className="ec" style={{ padding: "8px 4px" }}><div style={{ fontSize: 14, color: "#7A8597" }}>開始</div><input className="tin" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></div>
          <div className="ec" style={{ padding: "8px 4px" }}><div style={{ fontSize: 14, color: "#7A8597" }}>終了</div><input className="tin" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          <div className="ec" style={{ padding: "8px 4px" }}><div style={{ fontSize: 14, color: "#7A8597" }}>休憩 (h)</div><input className="tin" type="number" step={0.5} min={0} value={rest} onChange={(e) => setRest(Number(e.target.value))} /></div>
        </div>
        <div className="ec" style={{ padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div><div style={{ fontSize: 14, color: "#7A8597" }}>実働 {worked.toFixed(1)}h（8h＝1人工）</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: "#1F5193" }}>{(hours / 8).toFixed(1)} 人工 {ot > 0 && <span style={{ fontSize: 14, color: "#B4621A", whiteSpace: "nowrap" }}>＋ 残業 {ot}h</span>}</div></div>
          <span className="sp2 ok">X&apos;sion 一致</span>
        </div>
        <button className="big2" style={{ height: 46, marginTop: 2, opacity: locked || !orderId ? 0.5 : 1 }} disabled={loading || locked || !orderId} onClick={submit}>
          {locked ? "申請済み" : "登録して申請"}
        </button>
      </div>
    </Phone>
  );
}

/* SC157 承認 */
function ApprovalPhone({ sel, approvals }: { sel: boolean; approvals: Apr[] }) {
  const { call, loading } = useApi();
  const t = useT();
  const [f, setF] = useState<string>("all");
  const [toast, setToast] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const groups: [string, string, (a: Apr) => boolean][] = [
    ["all", `すべて ${approvals.length}`, () => true], ["budget", "予算", (a) => a.targetType === "budget"], ["po", "発注", (a) => a.targetType === "po"], ["expense", "経費", (a) => a.targetType === "expense"],
  ];
  const list = approvals.filter(groups.find((g) => g[0] === f)![2]);
  const first = open ?? list[0]?.id;
  const act = async (a: Apr, action: "approve" | "reject") => {
    const r = await call<{ status: string; next?: string }>("POST", `/api/approvals/${a.id}`, { action, comment: action === "reject" ? "スマートフォンから差戻し" : undefined });
    if (r) { setToast(action === "reject" ? "差戻しました" : r.next ? `承認しました|次の承認者（${r.next}）へ回付・LINE WORKS 通知済` : "承認しました|最終承認が完了しました"); setTimeout(() => setToast(null), 3500); }
  };
  return (
    <Phone sc={157} cap="承認" nav={2} sel={sel}>
      <div className="ibody" style={{ overflowY: "auto", paddingBottom: 12 }}>
        <div className="hd"><div className="cb">‹</div><b>承認依頼</b><div className="cb">⇅</div></div>
        <div className="fc">{groups.map(([k, l]) => <span key={k} className={f === k ? "on" : ""} onClick={() => { setF(k); setOpen(null); }}>{l}</span>)}</div>
        {list.length === 0 && <div className="ec"><div className="t">承認依頼はありません</div></div>}
        {list.map((a, i) => (
          <div key={a.id} className="ec" onClick={() => setOpen(a.id)} style={{ cursor: "pointer" }}>
            <div className="r1"><div className="nm"><span className="ini notr" style={{ background: AC[(i + 1) % AC.length] }}>{ini(t(a.applicant))}</span>{a.applicant}</div><span className="sp2 wt">承認待ち</span></div>
            <div className="t" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.title}</div>
            <div className="r2"><span><span className="tg2" style={{ background: "#F1F3F6" }}>{TARGET_LABEL[a.targetType as TargetType]}</span>{a.summary}</span></div>
            {a.id === first && (
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="ab" disabled={loading} onClick={(e) => { e.stopPropagation(); act(a, "reject"); }}>差戻し</button>
                <button className="ab p" disabled={loading} onClick={(e) => { e.stopPropagation(); act(a, "approve"); }}>承認する</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {toast && <div className="ftc"><div className="ok2">✓</div><div style={{ flex: 1 }}><b style={{ fontSize: 14 }}>{toast.split("|")[0]}</b>{toast.split("|")[1] && <div style={{ fontSize: 14, opacity: 0.75 }}>{toast.split("|")[1]}</div>}</div></div>}
    </Phone>
  );
}
