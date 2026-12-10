/**
 * JA → VI 翻訳エンジン (画面モックアップ index.html の setLang/tr を移植)
 * 1) 完全一致 2) 曜日・日付パターン 3) 辞書の部分一致 (長い語から) 4) 記号の置換
 */
import base from "./vi.base.json";
import extra from "./vi.app.json";
import screens from "./vi.screens.json";

export type Lang = "ja" | "vi";
export const LANGS: { code: Lang; label: string }[] = [{ code: "ja", label: "日本語" }, { code: "vi", label: "Tiếng Việt" }];

const VI: Record<string, string> = { ...(base as Record<string, string>), ...(screens as Record<string, string>), ...(extra as Record<string, string>) };
const keys = Object.keys(VI).sort((a, b) => b.length - a.length);
const RE = new RegExp(keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
export const JP = /[぀-ヿ一-鿿]/;
const WD: Record<string, string> = { 月: "T2", 火: "T3", 水: "T4", 木: "T5", 金: "T6", 土: "T7", 日: "CN" };
const cache = new Map<string, string>();

export function tr(s: string): string {
  if (!s || !JP.test(s)) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  let r = s;
  const t = s.trim();
  if (t.length === 1 && WD[t]) r = s.replace(t, WD[t]);
  else if (VI[t] !== undefined) r = s.replace(t, VI[t]);
  else if (/^[^\s｜]{2,}(一覧|詳細)$/.test(t) && !JP.test(tr(t.slice(0, -2)))) {
    // 「〇〇一覧」「〇〇詳細」→ "Danh sách 〇〇" / "Chi tiết 〇〇" (ベトナム語の語順)
    const head = tr(t.slice(0, -2));
    const first = head.split(" ")[0];
    // 普通名詞のみ小文字化 (Azbil・BtoB などの固有名詞はそのまま)
    const common = /[à-ỹđ]/i.test(first) || ["Master", "Kho", "Chi", "Danh", "Thi", "Sao"].includes(first);
    const lower = common ? head.charAt(0).toLowerCase() + head.slice(1) : head;
    r = s.replace(t, `${t.endsWith("一覧") ? "Danh sách" : "Chi tiết"} ${lower}`);
  }
  else {
    r = r.replace(/^(\s*\d+\/\d+) ([月火水木金土日])(\s*)$/, (_m, a, b, c) => `${a} ${WD[b]}${c}`);
    r = r.replace(/第(\d+)版/g, "v$1").replace(/第(\d+)回/g, "lần $1").replace(/(\d{4})年度/g, "Năm TC $1").replace(/(\d{4})年(\d{1,2})月/g, "tháng $2/$1");
    r = r.replace(/(\d+)日前/g, "$1 ngày trước").replace(/(\d+)日(?!前)/g, "$1 ngày");
    // 辞書語が連続する場合 (例: 社員マスタ + 一覧) は語の間に空白を入れる
    r = r.replace(RE, (m) => `\u0001${VI[m]}\u0002`)
      .replace(/([\p{L}\p{N})])\u0002\u0001([\p{L}\p{N}(])/gu, "$1 $2")
      .replace(/[\u0001\u0002]/g, "");
    r = r.replace(/(\d+)月度/g, "tháng $1").replace(/(\d+)月/g, "T$1").replace(/(\d{4})年/g, "$1").replace(/(\d+)年/g, "$1 năm")
      .replace(/(\d+)日前/g, "$1 ngày trước").replace(/(\d+)日/g, "$1 ngày").replace(/(\d+)件/g, "$1").replace(/(\d+)回/g, "$1 lần");
    r = r.replace(/、/g, ", ").replace(/。/g, ". ").replace(/・/g, " · ").replace(/（/g, " (").replace(/）/g, ")").replace(/：/g, ": ")
      .replace(/〜/g, "–").replace(/／/g, " / ").replace(/　/g, "  ").replace(/\( /g, "(");
  }
  cache.set(s, r);
  return r;
}

/** 言語に応じて翻訳 (ja はそのまま) */
export const translate = (lang: Lang, s: string) => (lang === "vi" ? tr(s) : s);
