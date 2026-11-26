import type { Metadata, Viewport } from "next";
import { Manrope, Onest } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin", "cyrillic"],
});

const onest = Onest({
  variable: "--font-display",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Графіки відключень HOE",
  description:
    "Погодинні відключення Хмельницькобленерго для однієї черги. Дані з hoe.com.ua.",
  applicationName: "HOE графіки",
  appleWebApp: {
    capable: true,
    title: "HOE графіки",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#090c10",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" className={`${manrope.variable} ${onest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
