import type { Metadata, Viewport } from "next";
import { Anek_Telugu, Bricolage_Grotesque, Figtree } from "next/font/google";
import { RegisterSW } from "@/components/mobile/RegisterSW";
import { LoadFailureNotice } from "@/components/LoadFailureNotice";
import { Celebrations } from "@/components/art/Celebrate";
import { ConfirmHost } from "@/components/shell/Confirm";
import "./globals.css";

// Figtree for the interface, Bricolage Grotesque for headings and figures, Anek Telugu for Telugu text in both
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap", axes: ["opsz"] });
const anekTelugu = Anek_Telugu({ subsets: ["telugu", "latin"], variable: "--font-anek-telugu", display: "swap" });

export const metadata: Metadata = {
  title: "Arcatic Marketing OS",
  description: "Brand-aware marketing planning, creation, publishing and learning.",
  manifest: "/manifest.webmanifest",
  applicationName: "Arcatic",
  appleWebApp: { capable: true, title: "Arcatic", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f3ea" }, { media: "(prefers-color-scheme: dark)", color: "#15120e" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable} ${anekTelugu.variable}`} suppressHydrationWarning>
      <head>
        {/* apply the saved theme before first paint (no flash) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("arcatic:theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}` }} />
      </head>
      <body className="min-h-dvh antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[var(--surface)] focus:px-3 focus:py-2">Skip to content</a>
        {children}
        <LoadFailureNotice />
        <Celebrations />
        <ConfirmHost />
        <RegisterSW />
      </body>
    </html>
  );
}
