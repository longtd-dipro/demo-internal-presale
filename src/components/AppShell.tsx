"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Dropdown } from "antd";
import { KeyOutlined, LogoutOutlined } from "@ant-design/icons";
import { NAV, findNav, type Badge, type NavNode } from "@/lib/nav";
import { canAccess, ROLES, type Role } from "@/lib/permissions";
import { LANGS } from "@/i18n/translate";
import { useI18n } from "@/i18n/I18n";
import { LOGO_FULL_W, LOGO_MARK_W } from "./logos";
import type { SessionUser } from "@/lib/server/session";

/** 画面モックアップ (index.html) と同一の線アイコン (24×24, stroke) */
const ICON: Record<string, string> = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  dash: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  sales: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  works: '<path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/>',
  buy: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  acct: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m9 9 3 3.5L15 9M12 12.5V16M9.5 13h5"/>',
  stock: '<path d="m21 8-9-5-9 5v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  master: '<ellipse cx="12" cy="5.5" rx="8" ry="2.5"/><path d="M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5"/>',
  meeting: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  inspect: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 15l2 2 4-4"/>',
  expense: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  batch: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  quality: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  partner: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 6"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M11 18h2"/>',
  swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  stogOpen: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/><path d="m15.5 10-2 2 2 2"/>',
  stogClosed: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/><path d="m13.5 10 2 2-2 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  bell: '<path d="M18 8.5a6 6 0 1 0-12 0c0 6.5-2.5 8.5-2.5 8.5h17S18 15 18 8.5"/><path d="M10.3 20.5a1.9 1.9 0 0 0 3.4 0"/>',
};
const Svg = ({ k, className }: { k: string; className?: string }) => <svg viewBox="0 0 24 24" className={className} dangerouslySetInnerHTML={{ __html: ICON[k] }} />;

export default function AppShell({ user, badges, children }: { user: SessionUser; badges: Record<Badge, number>; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams().toString();
  const { lang, setLang, t } = useI18n();
  const cur = findNav(pathname, search);
  const [col, setCol] = useState(false);
  const [mopen, setMopen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>(() => (cur ? { [cur.group.key]: true } : {}));
  const lgRef = useRef<HTMLDivElement>(null);
  const role = user.role as Role;

  useEffect(() => { setCol(localStorage.getItem("koji_side_col") === "1"); }, []);
  useEffect(() => { if (cur) setOpen((o) => ({ ...o, [cur.group.key]: true })); setMopen(false); }, [pathname, search]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const close = (e: MouseEvent) => { if (lgRef.current && !lgRef.current.contains(e.target as Node)) setLangOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleSide = () => { const v = !col; setCol(v); localStorage.setItem("koji_side_col", v ? "1" : "0"); };
  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); router.replace("/login"); router.refresh(); };
  const allowed = (href: string) => canAccess(role, href.split("?")[0]);
  const visible = (g: NavNode) => (g.href ? allowed(g.href) : (g.items ?? []).some((i) => allowed(i.href)));

  return (
    <div className={`app ${col ? "col" : ""} ${mopen ? "mopen" : ""}`}>
      <div className="sback" onClick={() => setMopen(false)} />
      <aside className="side">
        <div className="sscroll">
          <div className="brand">
            <div className="lcard" onClick={() => router.push("/flow")} title={t("千代田計装 基幹システム")}>
              <span className="lfull" dangerouslySetInnerHTML={{ __html: LOGO_FULL_W }} />
              <span className="lmark" dangerouslySetInnerHTML={{ __html: LOGO_MARK_W }} />
            </div>
            <div className="stog" onClick={toggleSide} title={t(col ? "メニューを開く" : "メニューを閉じる")}><Svg k={col ? "stogClosed" : "stogOpen"} /></div>
          </div>
          <nav className="snav">
            {NAV.filter(visible).map((g) => {
              if (g.href) return (
                <Link key={g.key} href={g.href} className={`ni ${cur?.group.key === g.key ? "on" : ""}`} title={t(g.label)}>
                  <Svg k={g.icon} /><span className="lb">{t(g.label)}</span>
                </Link>
              );
              const items = (g.items ?? []).filter((i) => allowed(i.href));
              const active = cur?.group.key === g.key;
              const isOpen = !!open[g.key] && !col;
              const hasBadge = items.some((i) => i.badge && badges[i.badge] > 0);
              return (
                <div key={g.key}>
                  <div className={`ni ${active ? "has" : ""} ${isOpen ? "open" : ""}`} title={t(g.label)}
                    onClick={() => (col ? (toggleSide(), setOpen((o) => ({ ...o, [g.key]: true }))) : setOpen((o) => ({ ...o, [g.key]: !o[g.key] })))}>
                    <Svg k={g.icon} /><span className="lb">{t(g.label)}</span>
                    {hasBadge && <i className="dot2" />}
                    <span className="cnt">{items.length}</span>
                    <Svg k="chev" className="chev" />
                  </div>
                  <div className={`sub ${isOpen ? "open" : ""}`}>
                    {items.map((i) => {
                      const on = cur?.leaf === i;
                      const n = i.badge ? badges[i.badge] : 0;
                      return (
                        <Link key={i.no ?? i.href} href={i.href} className={`si ${on ? "on" : ""} ${i.implemented ? "" : "todo"}`} title={`${i.no ? `No.${i.no} ` : ""}${t(i.label)}`}>
                          <span className="lb">{t(i.label)}</span>
                          {n > 0 && <span className={`pill ${i.badgeTone}`}>{n}</span>}
                          {i.plus && !on && <span className="plus" title={t("新規")} onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push(i.plus!); }}>+</span>}
                          {on && <Svg k="arrow" />}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
          <div className="sidefoot">
            Ver. 0.1.0（{t("プロトタイプ")}）<br />
            <a onClick={logout}>{t("ログアウト")}</a> ・ <a onClick={() => router.push("/account")}>{t("パスワード変更")}</a>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="ibtn hmb" title={t("メニュー")} onClick={() => setMopen(true)}><Svg k="stogClosed" /></button>
          <div className="crumb">
            {cur ? (cur.leaf ? <>{t(cur.group.label)} / <b>{t(cur.leaf.label)}</b></> : <b>{t(cur.group.label)}</b>) : <b>{t("千代田計装 基幹システム")}</b>}
          </div>
          <div className="tsearch">⌕<input placeholder={t("工事名・案件コード・取引先で検索")}
            onKeyDown={(e) => { const q = (e.target as HTMLInputElement).value.trim(); if (e.key === "Enter" && q) router.push(`/orders?q=${encodeURIComponent(q)}`); }} /></div>
          <div className={`lgw ${langOpen ? "op" : ""}`} ref={lgRef}>
            <button className="ibtn lgb" title="言語 / Ngôn ngữ" onClick={() => setLangOpen(!langOpen)}><Svg k="globe" /><b>{lang.toUpperCase()}</b></button>
            <div className="lgm notr">
              {LANGS.map((l) => (
                <button key={l.code} className={lang === l.code ? "on" : ""} onClick={() => { setLangOpen(false); if (l.code !== lang) setLang(l.code); }}>
                  <i>{l.code.toUpperCase()}</i><span>{l.label}</span>
                </button>
              ))}
            </div>
          </div>
          <button className="ibtn" title={t("通知")} onClick={() => router.push("/approvals")}><Svg k="bell" />{badges.approval > 0 && <span className="dot" />}</button>
          <Dropdown trigger={["click"]} menu={{ items: [
            { key: "role", label: <span className="text-mute">{t("権限")}: {t(ROLES[role])}</span>, disabled: true },
            { key: "pw", icon: <KeyOutlined />, label: t("パスワード変更"), onClick: () => router.push("/account") },
            { type: "divider" },
            { key: "logout", icon: <LogoutOutlined />, label: t("ログアウト"), danger: true, onClick: logout },
          ] }}>
            <div className="user">
              <div className="av notr">{user.name.split(" ")[0].slice(0, 2)}</div>
              <div><b>{user.name}</b><span>{t(user.dept)}・{t(user.position)}</span></div>
            </div>
          </Dropdown>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
