import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppProviders } from "@/providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  title: "ESPINAS — KPU Kabupaten Gorontalo",
  applicationName: "ESPINAS",
  description:
    "Sarana Pemantauan Informasi dan Pengelolaan Perjalanan Dinas secara elektronik Komisi Pemilihan Umum Kabupaten Gorontalo",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "ESPINAS",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icons/icon-192.png",
    shortcut: "/icons/icon-192.png",
    apple: "/icons/icon-maskable-192.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(sessionStorage.getItem("espinas_splash_seen"))return;var s=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;var m=window.matchMedia("(max-width: 767px)").matches;if(s||m){document.documentElement.setAttribute("data-espinas-splash","show");sessionStorage.setItem("espinas_splash_seen","1");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans min-h-full flex flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
