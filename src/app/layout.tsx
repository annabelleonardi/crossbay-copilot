import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CrossBay Copilot · 跨文化棱镜",
  description:
    "AI 跨境职场与文化对齐 Copilot — 知乎搜索 × 全网搜索 × 直答 Agent。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
