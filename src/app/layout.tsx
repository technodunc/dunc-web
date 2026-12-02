import type { Metadata } from "next";
import { Bebas_Neue, DM_Sans, Fraunces } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/Cart";
import { CartDrawer } from "@/components/CartDrawer";
import { Footer } from "@/components/Footer";
import { Loader } from "@/components/Loader";
import { Nav } from "@/components/Nav";
import { ScrollFX } from "@/components/ScrollFX";
import { WebMCP } from "@/components/WebMCP";
import { site } from "@/lib/site";

const display = Bebas_Neue({ weight: "400", subsets: ["latin"], variable: "--font-display-face" });
const body = DM_Sans({ subsets: ["latin"], variable: "--font-body-face" });
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: "%s — DUNC" },
  description: site.description,
  openGraph: {
    title: site.title,
    description: site.description,
    images: ["/products/mint-mojito.webp"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${fraunces.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Marks JS as available before paint, so scroll reveals can start hidden. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js');try{if(sessionStorage.getItem('dunc-loaded')==='1')document.documentElement.dataset.seen='1'}catch(e){}",
          }}
        />
        <noscript>
          <style>{`.intro .line>span,.intro .fade,.intro .rise{transform:none!important;opacity:1!important}`}</style>
        </noscript>
        <link rel="help" type="text/plain" href="/llms.txt" title="llms.txt" />
      </head>
      <body suppressHydrationWarning>
        <CartProvider>
          <Loader />
          <Nav />
          <main>{children}</main>
          <Footer />
          <CartDrawer />
          <ScrollFX />
          <WebMCP />
        </CartProvider>
      </body>
    </html>
  );
}
