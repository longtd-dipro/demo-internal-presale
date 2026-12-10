/**
 * 静的 HTML/CSS エクスポート (お客様レビュー用)
 *
 *   npx next build && npx next start -p 3200   # 別ターミナル
 *   npx tsx scripts/export-static.ts [出力先] [ベースURL]
 *
 * 実行中のアプリを Chrome で巡回し、描画済み DOM を保存する。
 *  - 画面は pages/ に 1 セット。ヘッダーの 🌐 で日本語/ベトナム語を切替 (辞書翻訳)
 *  - 全メニュー画面 + 未実装画面 (/screens/N) + 全サンプルレコードの詳細 + 各タブ
 *  - antd の CSS-in-JS は assets/antd.css に集約、Next の CSS/フォントは assets/ にコピー
 *  - リンクは相対パスの .html に書き換え。サーバー・DB 不要でブラウザで開ける
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer, { type Page } from "puppeteer-core";
import { Pool } from "pg";
import "dotenv/config";
import { NAV, ROUTE, SCREENS } from "../src/lib/nav";

const OUT = path.resolve(process.argv[2] ?? "../koji-static-review");
const BASE = process.argv[3] ?? "http://localhost:3200";
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const LANGS = ["ja"] as const; // 1 セットのみ出力し、ベトナム語はブラウザ上で辞書翻訳 (assets/i18n.js)
const DIR = "pages";

/** URL → 出力ファイル名 (フラット) */
function fileOf(u: string) {
  const url = new URL(u, BASE);
  let name = url.pathname.replace(/^\/|\/$/g, "").replace(/\//g, "_") || "index";
  const qs = [...url.searchParams.entries()].filter(([k]) => ["tab", "sc", "cat"].includes(k));
  if (qs.length) name += "__" + qs.map(([k, v]) => `${k}-${v}`).join("_");
  return name + ".html";
}

async function collectUrls() {
  const set = new Set<string>(["/login", "/flow", "/account", "/integrations"]);
  for (const g of NAV) {
    if (g.href) set.add(g.href);
    for (const i of g.items ?? []) if (i.href !== "/login") set.add(i.href);
  }
  for (const no of Object.keys(SCREENS)) if (!ROUTE[Number(no)]) set.add(`/screens/${no}`);
  for (const t of ["info", "budget", "purchase", "billing", "cost", "meetings", "history"]) set.add(`/orders/1?tab=${t}`);
  set.delete("/orders/1");
  if (!process.env.FULL) return [...set];
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const ids = async (t: string) => (await pool.query(`select id from ${t} order by id`)).rows.map((r) => r.id as number);
  for (const id of await ids("orders")) for (const tab of ["info", "budget", "purchase", "billing", "cost", "meetings", "history"]) set.add(`/orders/${id}?tab=${tab}`);
  for (const [t, p] of [["deals", "deals"], ["estimates", "estimates"], ["buildings", "buildings"], ["vendors", "vendors"], ["purchase_orders", "purchase-orders"]] as const)
    for (const id of await ids(t)) set.add(`/${p}/${id}`);
  for (const c of ["unit", "tax", "market", "office", "account", "bank", "payterm", "worktype", "costitem", "employee"]) set.add(`/masters?cat=${c}`);
  await pool.end();
  return [...set];
}

/** ブラウザ内で DOM を静的化: スクリプト除去・リンク書き換え・入力値の固定 */
async function staticize(page: Page, map: Record<string, string>, lang: string, tabFiles: string[] | null, self: string) {
  await page.evaluate((map, lang, tabFiles, self) => {
    const other = lang === "ja" ? "vi" : "ja";
    const toFile = (href: string | null) => {
      if (!href || href.startsWith("#") || href.startsWith("javascript")) return null;
      const u = new URL(href, location.origin);
      if (u.origin !== location.origin) return href;
      const key = u.pathname + (u.search || "");
      return map[key] ?? map[u.pathname] ?? null;
    };
    document.querySelectorAll("script,link[rel=preload][as=script],link[rel=modulepreload],next-route-announcer,nextjs-portal,template").forEach((e) => e.remove());
    document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
      const f = toFile(a.getAttribute("href"));
      if (f) a.setAttribute("href", f); else { a.removeAttribute("href"); a.classList.add("x-nolink"); }
    });
    document.querySelectorAll<HTMLElement>("[data-href]").forEach((e) => { const f = toFile(e.getAttribute("data-href")); if (f) e.setAttribute("data-href", f); else e.removeAttribute("data-href"); });
    // タブ: 各タブを別ファイルとして保存したものへリンク
    if (tabFiles) document.querySelector(".ant-tabs")?.querySelectorAll<HTMLElement>(":scope > .ant-tabs-nav .ant-tabs-tab").forEach((t, i) => { if (tabFiles[i]) t.setAttribute("data-href", tabFiles[i]); });
    // 言語切替: 同じ画面の他言語版へ
    void other; void self; // 言語切替は assets/i18n.js が処理
    // ログイン画面のボタン → ダッシュボード
    if (location.pathname === "/login") document.querySelectorAll<HTMLElement>("button[type=submit]").forEach((b) => b.setAttribute("data-href", map["/dashboard"]));
    // 入力値を属性に固定
    document.querySelectorAll<HTMLInputElement>("input").forEach((i) => { if (i.type === "checkbox" || i.type === "radio") { if (i.checked) i.setAttribute("checked", ""); } else i.setAttribute("value", i.value); });
    document.querySelectorAll<HTMLTextAreaElement>("textarea").forEach((t) => { t.textContent = t.value; });
    document.documentElement.classList.remove("tr-ready", "lang-vi");
    document.documentElement.setAttribute("lang", "ja"); document.documentElement.setAttribute("data-lang", "ja");
    document.documentElement.setAttribute("data-static", "1");
  }, map, lang, tabFiles, self);
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, "assets/media"), { recursive: true });
  const urls = (await collectUrls()).slice(0, Number(process.env.LIMIT) || undefined);
  const map: Record<string, string> = {};
  for (const u of urls) map[u] = fileOf(u);
  for (const [k, v] of Object.entries({ "/": "dashboard.html", "/dashboard": "dashboard.html" })) map[k] ??= v;
  console.log(`${urls.length} URLs × ${LANGS.length} 言語`);

  // ログイン (管理者: 全メニューを表示)
  const res = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ loginId: "CK00001", password: "password" }) });
  const session = res.headers.get("set-cookie")!.split(";")[0].split("=");

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const styles = new Map<string, string>(); // antd CSS (重複排除)
  const cssFiles = new Set<string>();
  const doneCss = new Set<string>();
  let count = 0;
  // 補助ファイルとトップページは最初に配置 (途中で開いても表示が崩れないように)
  fs.copyFileSync(path.resolve("scripts/static/static.js"), path.join(OUT, "assets/static.js"));
  fs.copyFileSync(path.resolve("scripts/static/static.css"), path.join(OUT, "assets/static.css"));
  fs.copyFileSync(path.resolve("scripts/static/index.html"), path.join(OUT, "index.html"));
  const dict = Object.assign({}, ...["vi.base.json", "vi.screens.json", "vi.app.json"].map((f) => JSON.parse(fs.readFileSync(path.resolve("src/i18n", f), "utf8"))));
  fs.writeFileSync(path.join(OUT, "assets/i18n.js"), `window.__MOCK_VI__ = ${JSON.stringify(dict)};\n` + fs.readFileSync(path.resolve("scripts/static/i18n-engine.js"), "utf8"));
  const flushAssets = async () => {
    fs.writeFileSync(path.join(OUT, "assets/antd.css"), [...styles.values()].join("\n"));
    for (const f of cssFiles) {
      if (doneCss.has(f)) continue;
      let css = await (await fetch(`${BASE}/_next/static/${f}`)).text();
      const media = [...css.matchAll(/url\((?:\.\.\/media|\/_next\/static\/media)\/([^)]+)\)/g)].map((m) => m[1]);
      for (const m of new Set(media)) {
        const r = await fetch(`${BASE}/_next/static/media/${m}`);
        if (r.ok) fs.writeFileSync(path.join(OUT, "assets/media", m), Buffer.from(await r.arrayBuffer()));
      }
      css = css.replace(/url\((?:\.\.\/media|\/_next\/static\/media)\//g, `url(${f.split("/").length > 2 ? "../../" : "../"}media/`);
      fs.mkdirSync(path.dirname(path.join(OUT, "assets", f)), { recursive: true });
      fs.writeFileSync(path.join(OUT, "assets", f), css);
      doneCss.add(f);
    }
  };

  for (const lang of LANGS) {
    fs.mkdirSync(path.join(OUT, DIR), { recursive: true });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.evaluateOnNewDocument("window.__name = function (f) { return f; };"); // tsx(esbuild) の keepNames 対策
    const host = new URL(BASE).hostname;
    await page.setCookie({ name: session[0], value: session[1], domain: host, path: "/" }, { name: "koji_lang", value: lang, domain: host, path: "/" });

    const save = async (file: string) => {
      let html = await page.content();
      html = html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/g, (_m, _a, body: string) => { if (body.trim()) styles.set(body, body); return ""; });
      html = html.replace(/<link([^>]+)href="\/_next\/static\/(css|chunks)\/([^"]+\.css)"([^>]*)>/g, (_m, a, dir, name, b) => { cssFiles.add(`${dir}/${name}`); return `<link${a}href="../assets/${dir}/${name}"${b}>`; });
      html = html.replace(/<link[^>]+href="\/_next\/static\/media\/[^"]+"[^>]*>/g, "");
      html = html.replace("</head>", `<link rel="stylesheet" href="../assets/antd.css"><link rel="stylesheet" href="../assets/static.css"><script src="../assets/i18n.js"></script></head>`);
      html = html.replace("</body>", `<script src="../assets/static.js"></script></body>`);
      fs.writeFileSync(path.join(OUT, DIR, file), html);
      count++;
    };
    const open = async (u: string) => {
      await page.goto(BASE + u, { waitUntil: "networkidle0", timeout: 60000 });
      await page.waitForFunction(() => document.documentElement.classList.contains("tr-ready"), { timeout: 15000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 250));
    };

    for (const [i, u] of urls.entries()) {
      const file = map[u];
      await open(u);
      // ページ内タブ (URL を持たないもの) は各タブを別ファイルで保存
      const tabCount = u.startsWith("/orders/") && u.includes("tab=") ? 0
        : await page.evaluate(() => document.querySelector(".ant-tabs")?.querySelectorAll(":scope > .ant-tabs-nav .ant-tabs-tab").length ?? 0);
      if (u.startsWith("/orders/") && u.includes("tab=")) {
        const id = u.split("/")[2].split("?")[0];
        const tabs = ["info", "budget", "purchase", "billing", "cost", "meetings", "history"].map((t) => map[`/orders/${id}?tab=${t}`]);
        await staticize(page, map, lang, tabs, file);
        await save(file);
      } else if (tabCount > 1) {
        const files = Array.from({ length: tabCount }, (_, k) => (k === 0 ? file : file.replace(/\.html$/, `__t${k}.html`)));
        for (let k = 0; k < tabCount; k++) {
          if (k > 0) {
            await open(u);
            await page.evaluate((k) => (document.querySelector(".ant-tabs")!.querySelectorAll(":scope > .ant-tabs-nav .ant-tabs-tab")[k] as HTMLElement).click(), k);
            await new Promise((r) => setTimeout(r, 400));
          }
          await staticize(page, map, lang, files, files[k]);
          await save(files[k]);
        }
      } else {
        await staticize(page, map, lang, null, file);
        await save(file);
      }
      if (i % 10 === 0) { await flushAssets(); console.log(`[${lang}] ${i + 1}/${urls.length} ${u}`); }
    }
    await page.close();
  }
  await browser.close();

  await flushAssets();
  fs.writeFileSync(path.join(OUT, DIR, "index.html"), `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=flow.html"><a href="flow.html">flow</a>`);
  console.log(`完了: ${count} ページ → ${OUT}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
