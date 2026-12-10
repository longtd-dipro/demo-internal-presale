"use client";
import { App, ConfigProvider } from "antd";
import jaJP from "antd/locale/ja_JP";
import viVN from "antd/locale/vi_VN";
import dayjs from "dayjs";
import "dayjs/locale/ja";
import "dayjs/locale/vi";
import { I18nProvider } from "@/i18n/I18n";
import type { Lang } from "@/i18n/translate";

/** Primary はモックアップ準拠: #1F5193 → #017B92 のグラデーション (ボタンは globals.css) */
export default function Providers({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  dayjs.locale(lang === "vi" ? "vi" : "ja");
  return (
    <ConfigProvider
      locale={lang === "vi" ? viVN : jaJP}
      button={{ autoInsertSpace: false }}
      theme={{
        token: {
          colorPrimary: "#1F5193",
          colorLink: "#1F5193",
          colorInfo: "#017B92",
          colorSuccess: "#1E8E5A",
          colorWarning: "#B7791F",
          colorError: "#C63B2B",
          colorText: "#13233D",
          colorTextSecondary: "#55657D",
          colorTextTertiary: "#8A97AA",
          colorBorder: "#D5DCE5",
          colorBorderSecondary: "#E3E8EF",
          colorBgLayout: "#F5F7FA",
          borderRadius: 6,
          borderRadiusLG: 8,
          fontSize: 15,
          fontSizeSM: 14,
          fontSizeLG: 16,
          fontSizeXL: 20,
          fontFamily: 'var(--font-noto), "Noto Sans JP", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif',
          controlHeight: 38,
          controlHeightSM: 30,
        },
        components: {
          Card: { headerFontSize: 16, headerHeight: 48 },
          Table: { headerBg: "#F7F9FC", rowHoverBg: "#F5F8FD", cellPaddingBlock: 10, cellFontSizeSM: 14, cellFontSizeMD: 14.5, cellFontSize: 15 },
          Tabs: { titleFontSize: 15 },
          Tag: { defaultBg: "#F0F2F5" },
          Badge: { textFontSizeSM: 14, textFontSize: 14 },
        },
      }}
    >
      <App>
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </App>
    </ConfigProvider>
  );
}
