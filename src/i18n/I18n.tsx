"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { JP, tr, translate, type Lang } from "./translate";

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (s: string) => string };
const I18nCtx = createContext<Ctx>({ lang: "ja", setLang: () => {}, t: (s) => s });
export const useI18n = () => useContext(I18nCtx);
export const useT = () => useContext(I18nCtx).t;

/** 翻訳しない要素 (氏名アバター・言語名など) */
const SKIP = "script,style,textarea,[data-notr],.notr";

function trNode(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement;
    if (p && !p.closest(SKIP)) { const v = tr(root.nodeValue ?? ""); if (v !== root.nodeValue) root.nodeValue = v; }
    return;
  }
  if (!(root instanceof Element) || root.closest(SKIP)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const list: Node[] = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (JP.test(n.nodeValue ?? "")) list.push(n);
  list.forEach((n) => { const v = tr(n.nodeValue ?? ""); if (v !== n.nodeValue) n.nodeValue = v; });
  const attrs = (e: Element) => ["placeholder", "title", "aria-label"].forEach((a) => { const v = e.getAttribute(a); if (v && JP.test(v)) e.setAttribute(a, tr(v)); });
  attrs(root);
  root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(attrs);
}

/**
 * ページ本文の自動翻訳: 画面モックアップと同じく辞書ベースで DOM のテキストを置換し、
 * React による再描画 (テキスト変更・ノード追加) は MutationObserver で再翻訳する。
 * 入力値 (value) は変更しないため、フォームの値・DB の値は常に日本語のまま。
 */
function useAutoTranslate(lang: Lang) {
  useEffect(() => {
    const html = document.documentElement;
    if (lang !== "vi") { html.classList.add("tr-ready"); return; }
    let obs: MutationObserver | null = null;
    const on = () => obs!.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title"] });
    obs = new MutationObserver((ms) => {
      obs!.disconnect();
      for (const m of ms) {
        if (m.type === "characterData") trNode(m.target);
        else if (m.type === "attributes") trNode(m.target);
        else m.addedNodes.forEach(trNode);
      }
      on();
    });
    // React のハイドレーション完了後に DOM を翻訳する (ハイドレーション不一致を避ける)
    let timer = 0;
    const start = () => { timer = window.setTimeout(() => { trNode(document.body); html.classList.add("tr-ready"); on(); }, 30); };
    if (document.readyState === "complete") start(); else window.addEventListener("load", start, { once: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("load", start); obs?.disconnect(); };
  }, [lang]);
}

export function I18nProvider({ lang: initial, children }: { lang: Lang; children: React.ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initial);
  useAutoTranslate(lang);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dataset.lang = lang; document.title = lang === "vi" ? "Chiyoda Keiso – Hệ thống lõi" : "千代田計装 基幹システム"; }, [lang]);
  const setLang = useCallback((l: Lang) => {
    document.cookie = `koji_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    if (l === "ja") { location.reload(); return; } // 翻訳済み DOM を日本語へ戻すため再読込
    setLangState(l);
    router.refresh();
  }, [router]);
  const t = useCallback((s: string) => translate(lang, s), [lang]);
  return <I18nCtx.Provider value={{ lang, setLang, t }}>{children}</I18nCtx.Provider>;
}
