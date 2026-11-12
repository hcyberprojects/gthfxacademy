import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/app";

export const metadata: Metadata = {
  title: "GTH Trading Academy",
  description: "Premium forex trading education in Tamil.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          {children}
        </AppProvider>
      </body>
    </html>
  );
}