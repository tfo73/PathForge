import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";

const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PathForge — Potansiyelinden Geleceğine",
  description:
    "Mevcut yetkinliklerini hedeflediğin rolle ölç, eksiklerin için gün gün kanıtlanmış bir çalışma planı çıkar ve adaptif teknik mülakatla hazır olduğunu doğrula.",
  icons: {
    icon: "/appIcon.jpeg",
    apple: "/appIcon.jpeg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F5F5F7",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={inter.variable}>
      <body className="font-sans antialiased bg-[#F5F5F7] text-[#1D1D1F] selection:bg-[#0A4DA2]/15 selection:text-[#0A4DA2]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
