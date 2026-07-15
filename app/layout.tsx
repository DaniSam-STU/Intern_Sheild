import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/ui/Navbar";

export const metadata: Metadata = {
  title: "InternShield – Protect Yourself from Fake Internships",
  description:
    "Instantly verify if an internship or company is legitimate. InternShield analyzes domains, SSL, keywords, and offer letters to generate a trust score.",
  keywords: ["internship scam", "fake internship", "internship verification", "trust score"],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col bg-[#F0F4F8] font-sans">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="py-6 text-center text-xs text-slate-400 border-t border-slate-200 bg-white">
          © {new Date().getFullYear()} InternShield · Protecting students from internship fraud
        </footer>
      </body>
    </html>
  );
}
