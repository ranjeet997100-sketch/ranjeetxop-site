import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://ranjeetxop.in"),
  title: "Ranjeet Sharma | FinTech, Equity Research & DCF Valuation Lab",
  description:
    "Portfolio of Ranjeet Sharma (PGDM in FinTech, FMVA®, NISM Series XV Research Analyst). Explore experience, certifications, and an interactive client-side DCF Valuation Lab.",
  keywords: [
    "Ranjeet Sharma",
    "ranjeetxop.in",
    "PGDM FinTech",
    "FMVA",
    "NISM Series XV",
    "Equity Research",
    "DCF Valuation",
    "Financial Modeling",
  ],
  openGraph: {
    title: "Ranjeet Sharma | FinTech, Equity Research & DCF Valuation Lab",
    description:
      "PGDM in FinTech, FMVA®, and NISM Series XV Research Analyst. Interactive DCF Valuation Lab & FinTech Portfolio.",
    url: "https://ranjeetxop.in",
    siteName: "ranjeetxop.in",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased bg-slate-50 text-slate-900 selection:bg-emerald-200 selection:text-slate-950">
        {children}
      </body>
    </html>
  );
}
