import React from "react";
import Footer from "@/components/layout/footer";

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col flex-grow">
      <main className="flex-grow">
        {children}
      </main>
      <Footer />
    </div>
  );
}

