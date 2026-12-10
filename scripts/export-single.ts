/**
 * Snapshot 1 route → 1 file HTML standalone + data JSON embedded.
 *
 *   npx tsx scripts/export-single.ts [URL-path] [OUT.html] [DATA-endpoint]
 *   npx tsx scripts/export-single.ts "/deals?new=1" ./deals-new.html /api/crud/deals
 *
 * Yêu cầu: dev/prod server đang chạy (BASE_URL env, default http://localhost:6001).
 */
import fs from "node:fs";
import puppeteer from "puppeteer-core";
import "dotenv/config";

const URL_PATH = process.argv[2] ?? "/deals?new=1";
const OUT = process.argv[3] ?? "./export-single.html";
const DATA_EP = process.argv[4]; // ví dụ /api/crud/deals
const BASE = process.env.BASE_URL ?? "http://localhost:6001";
const CHROME = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MAX_FONT = 500_000; // skip font > 500KB để khỏi phình file

async function main() {
  // 1. Login lấy session cookie
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loginId: "CK00001", password: "password" }),
  });
  if (!loginRes.ok) throw new Error(`Login failed ${loginRes.status}`);
  const setCookie = loginRes.headers.get("set-cookie")!;
  const [name, value] = setCookie.split(";")[0].split("=");

  // 2. Browser
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.evaluateOnNewDocument("window.__name = function (f) { return f; };");
  const host = new URL(BASE).hostname;
  await page.setCookie(
    { name, value, domain: host, path: "/" },
    { name: "koji_lang", value: "ja", domain: host, path: "/" }
  );

  // 3. Render route
  console.log(`→ ${BASE}${URL_PATH}`);
  await page.goto(BASE + URL_PATH, { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForFunction(() => document.documentElement.classList.contains("tr-ready"), { timeout: 15000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 400));

  // 4. Freeze state + strip runtime scripts/links
  await page.evaluate(() => {
    document.querySelectorAll("script,link[rel=preload][as=script],link[rel=modulepreload],next-route-announcer,nextjs-portal,template").forEach((e) => e.remove());
    document.querySelectorAll<HTMLInputElement>("input").forEach((i) => {
      if (i.type === "checkbox" || i.type === "radio") { if (i.checked) i.setAttribute("checked", ""); }
      else i.setAttribute("value", i.value);
    });
    document.querySelectorAll<HTMLTextAreaElement>("textarea").forEach((t) => { t.textContent = t.value; });
    document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
      const h = a.getAttribute("href") ?? "";
      if (!h.startsWith("#")) { a.removeAttribute("href"); a.classList.add("x-nolink"); }
    });
    document.documentElement.setAttribute("data-static", "1");
  });

  let html = await page.content();

  // 5. Inline CSS từ /_next/static/
  const linkRe = /<link[^>]+href="\/_next\/static\/(css|chunks)\/([^"]+\.css)"[^>]*>/g;
  const links = [...html.matchAll(linkRe)];
  for (const m of links) {
    const url = `${BASE}/_next/static/${m[1]}/${m[2]}`;
    let css = await (await fetch(url)).text();
    const fontUrls = new Set([...css.matchAll(/url\((?:\.\.\/media|\/_next\/static\/media)\/([^)]+)\)/g)].map((x) => x[1]));
    for (const fm of fontUrls) {
      const r = await fetch(`${BASE}/_next/static/media/${fm}`);
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      const pat = new RegExp(`url\\((?:\\.\\.\\/media|\\/_next\\/static\\/media)\\/${fm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)`, "g");
      if (buf.length > MAX_FONT) { css = css.replace(pat, "url(about:blank)"); continue; }
      const ext = fm.split(".").pop()!.toLowerCase();
      const mime = ext === "woff2" ? "font/woff2" : ext === "woff" ? "font/woff" : ext === "ttf" ? "font/ttf" : "application/octet-stream";
      const data = `data:${mime};base64,${buf.toString("base64")}`;
      css = css.replace(pat, `url(${data})`);
    }
    html = html.replace(m[0], `<style>${css}</style>`);
  }
  html = html.replace(/<link[^>]+href="\/_next\/static\/media\/[^"]+"[^>]*>/g, "");

  // 6. Fetch data JSON và embed
  let dataTag = "";
  if (DATA_EP) {
    console.log(`→ fetching ${DATA_EP}`);
    const r = await fetch(BASE + DATA_EP, { headers: { Cookie: `${name}=${value}` } });
    if (r.ok) {
      const body = await r.text();
      dataTag = `<script id="__DATA__" type="application/json" data-endpoint="${DATA_EP}">${body.replace(/<\/script>/gi, "<\\/script>")}</script>`;
      console.log(`  ✓ ${(body.length / 1024).toFixed(1)}KB`);
    } else {
      console.warn(`  ⚠ data fetch ${r.status}`);
    }
  }
  html = html.replace("</body>", `${dataTag}</body>`);

  fs.writeFileSync(OUT, html);
  const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
  console.log(`✓ ${OUT} (${kb}KB)`);
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
