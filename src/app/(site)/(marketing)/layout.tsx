import React from "react";
import { Space_Mono } from "next/font/google";
import Footer from "@/components/layout/footer";

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
  preload: false,
});

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${spaceMono.variable} flex flex-col flex-grow`}>
      <main className="flex-grow">
        {children}
      </main>
      <Footer />
    </div>
  );
}

