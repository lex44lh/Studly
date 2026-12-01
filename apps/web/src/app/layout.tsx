import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import AppShell from "@/components/AppShell";
import { campusThemeBootstrap } from "@/lib/campus-theme";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  title: "STUDLY",
  description: "Student Services Marketplace",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-studly-nonce") ?? undefined;
  return (
    <html lang="ru" suppressHydrationWarning>
      <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: campusThemeBootstrap }} /></head>
      <body>
        <AuthProvider nonce={nonce}><AppShell>{children}</AppShell></AuthProvider>
      </body>
    </html>
  );
}
