import dayjs from "dayjs";

export const yen = (n: number | null | undefined) => (n == null ? "" : (Number(n) < 0 ? "-¥" : "¥") + Math.abs(Math.round(Number(n))).toLocaleString("ja-JP"));
export const num = (n: number | string | null | undefined, d = 0) =>
  n == null || n === "" ? "" : Number(n).toLocaleString("ja-JP", { maximumFractionDigits: d });
export const man = (n: number) => Math.round(n / 10000).toLocaleString("ja-JP");
export const oku = (n: number) => (n / 100000000).toFixed(2);
export const pct = (n: number, d = 1) => (isFinite(n) ? (n * 100).toFixed(d) + "%" : "—");
export const ymd = (d?: string | Date | null) => (d ? dayjs(d).format("YYYY/MM/DD") : "");
export const ymdhm = (d?: string | Date | null) => (d ? dayjs(d).format("YYYY/MM/DD HH:mm") : "");
export const today = () => dayjs().format("YYYY-MM-DD");

/** ステータス → antd Tag の色 */
export const STATUS_COLOR: Record<string, string> = {
  承認待ち: "warning", 承認済: "success", 差戻し: "error", 下書き: "default", 申請中: "processing",
  完了: "success", 進行中: "processing", 未着手: "default", 遅延: "error", 予定: "default",
  送信済: "success", 未送信: "warning", エラー: "error", 対象外: "default", 正常: "success",
  本登録: "success", 仮登録: "warning", 審査中: "processing", 取引停止: "error",
  引合: "default", 提案中: "processing", 見積提出: "cyan", 受注: "success", 失注: "error",
  未発行: "default", 発行済: "processing", 一部入金: "warning", 入金済: "success", 期日超過: "error",
  未検収: "warning", 検収済: "success", 取消済: "default", 確定: "processing", 支払済: "success",
  未成: "processing", 完成: "success", 有効: "success", 無効: "default", 依頼中: "warning", 作成中: "processing",
  未消込: "warning", 消込済: "success", 取下げ: "default", 取戻し: "default", 確認済: "success", 依頼済: "processing", 回答済: "success",
  受付: "processing", 確認待ち: "warning", 対応済: "success", 要確認: "warning", 未確認: "default", 差異あり: "error", 未照合: "warning", 配賦済: "processing",
  検品待ち: "warning", 受領確認済: "success", 連携確認済: "success", 受領済: "processing", 照合済: "success", 未受領: "warning", 記録中: "processing", 是正中: "warning", 出荷済: "processing", 受領確認: "success", 入庫済: "success",
};
