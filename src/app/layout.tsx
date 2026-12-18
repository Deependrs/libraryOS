import type { Metadata, Viewport } from "next";
import {
  DM_Mono,
  Inter,
  JetBrains_Mono,
  Manrope,
  Noto_Sans_Devanagari,
  Plus_Jakarta_Sans,
  Young_Serif,
} from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { CapacitorNativeBridge } from "@/components/mobile/CapacitorNativeBridge";
import "./globals.css";

const youngSerif = Young_Serif({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-young-serif",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-manrope",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-dm-mono",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-devanagari",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-mono",
});

export const viewport: Viewport = {
  themeColor: "#365CFF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://libraryos-india.vercel.app"),
  applicationName: "ChapterAtoZ",
  manifest: "/manifest.webmanifest",
  alternates: {
    canonical: "/",
  },
  title: "ChapterAtoZ | Discover Study Libraries & Manage Reading Rooms",
  description:
    "ChapterAtoZ (LEARN • PRACTICE • GROW) connects students with study spaces through ChapterAtoZ Libraries while helping library owners manage seats, shifts, memberships, payments and enquiries.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ChapterAtoZ",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/brand/chapteratoz/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/chapteratoz/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/brand/chapteratoz/favicon-180x180.png",
  },
  openGraph: {
    title: "ChapterAtoZ | Discover Study Libraries & Manage Reading Rooms",
    description:
      "Discover study spaces and manage independent libraries with ChapterAtoZ Libraries — part of the ChapterAtoZ education ecosystem.",
    url: "https://libraryos-india.vercel.app/",
    siteName: "ChapterAtoZ",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ChapterAtoZ | Discover Study Libraries & Manage Reading Rooms",
    description:
      "Discover study spaces and manage independent libraries with ChapterAtoZ Libraries — LEARN • PRACTICE • GROW.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${youngSerif.variable} ${manrope.variable} ${dmMono.variable} ${plusJakarta.variable} ${inter.variable} ${notoDevanagari.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh overflow-x-clip antialiased bg-[#F8FAFC] text-[#0F172A] selection:bg-[#2563EB]/15 selection:text-[#1E3A8A]">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <CapacitorNativeBridge />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
