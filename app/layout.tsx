import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mapzy | Business growth, made clear",
  description: "A private client portal for Mapzy-managed business profiles.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
