"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "@/components/icons";
import { LeadsWorkspace } from "@/components/leads/LeadsWorkspace";

function LeadsPageContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const rawSection = searchParams.get("section");
  const initialSection =
    rawSection === "forms" || rawSection === "vendor" || rawSection === "leads"
      ? rawSection
      : "leads";

  return <LeadsWorkspace initialToken={token} initialSection={initialSection} />;
}

export default function LeadsPage() {
  return (
    <div className="min-h-screen bg-[#EFECE5] dark:bg-black pt-20 pb-10 transition-colors duration-300">
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 text-[#FF5C33] animate-spin" />
          </div>
        }
      >
        <LeadsPageContent />
      </Suspense>
    </div>
  );
}
