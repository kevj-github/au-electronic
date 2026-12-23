import type { Metadata } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "next-themes";
import "./globals.css";

// IBM Plex WOFF2 files from IBM/plex at 73100777 keep font downloads out of the build.
const plexSans = localFont({
  src: "./fonts/ibm-plex-sans.woff2",
  weight: "400 700",
  variable: "--font-ibm-plex-sans",
  display: "swap",
});

const plexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-regular.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-medium.woff2", weight: "500" },
    { path: "./fonts/ibm-plex-mono-semibold.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-mono-bold.woff2", weight: "700" },
  ],
  variable: "--font-ibm-plex-mono",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: {
    default: "AU Electronic",
    template: "%s | AU Electronic",
  },
  description: "Sistem manajemen pesanan AU Electronic",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="au-electronic-theme">
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
