import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import Providers from "@/components/Providers";
import { getLang } from "@/i18n/server";
import "./globals.css";
import "./shell.css";

const noto = Noto_Sans_JP({ weight: ["400", "500", "700"], subsets: ["latin", "vietnamese"], variable: "--font-noto", preload: false, display: "swap" });

export const metadata: Metadata = {
  title: "千代田計装 基幹システム",
  description: "商談・見積・受注・実行予算・発注・出面・検収・請求・支払を全部門で共有する基幹システム (プロトタイプ)",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} data-lang={lang} className={noto.variable} suppressHydrationWarning>
      <body>
        <AntdRegistry layer>
          <Providers lang={lang}>{children}</Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
