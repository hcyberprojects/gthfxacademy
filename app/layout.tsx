import type { Metadata } from "next";
import { Cormorant_Garamond, Manrope, Noto_Sans_Tamil } from "next/font/google";
// @ts-ignore CSS imports are handled by Next.js.
import "./globals.css";
import { AppProvider } from "@/lib/app";

const display = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display" });
const body = Manrope({ subsets: ["latin"], variable: "--font-body" });
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil" });

export const metadata: Metadata = { title: "GTH Trading Academy", description: "Premium forex trading education in Tamil and English." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${tamil.variable}`}>
      <body><AppProvider>{children}</AppProvider></body>
    </html>
  );
}
