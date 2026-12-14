import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { cookies } from "next/headers";
import { ThemeToaster } from "@/components/admin/ThemeToggle";
import { THEME_COOKIE } from "@/lib/admin/theme";
import "./admin.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: { default: "DUNC Admin", template: "%s · DUNC Admin" },
  // The portal must never show up in search results.
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

// Root layout for the admin portal. The storefront has its own root layout
// in src/app/(site), so neither loads the other's styles or scripts.
export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  // The switch saves "light" or "dark". Any other value means: follow the device.
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = saved === "light" || saved === "dark" ? saved : undefined;
  return (
    <html lang="en" data-theme={theme} className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-bg text-fg">
        {children}
        <ThemeToaster />
      </body>
    </html>
  );
}
