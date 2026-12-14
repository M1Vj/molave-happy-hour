import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--inter" });
export const metadata: Metadata = {
  title: "Molave Happy Hour Awards",
  description: "Choose your nominees for the Molave Happy Hour Awards.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={inter.variable}>
    <body><a className="skip" href="#main">Skip to content</a>{children}</body>
  </html>;
}
