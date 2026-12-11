/** CSV ダウンロード (Excel で開けるよう BOM 付き UTF-8) */
export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
  a.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  // データ出力履歴に記録
  fetch("/api/export-log", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.slice(0, 100), count: rows.length }) }).catch(() => {});
}
