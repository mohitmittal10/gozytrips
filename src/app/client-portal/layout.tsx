import React from "react";
import type { Metadata } from "next";
import "../globals.css";

export const metadata: Metadata = {
  title: "Your Trip | GozyTrips",
  description: "Follow your trip planning progress, browse your day-by-day itinerary, and chat directly with your travel planner.",
};

export default function ClientPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Intentionally a minimal layout — no CRM sidebar, no nav.
    // The page itself renders the branding from the form's agent data.
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#07090D] text-slate-900 dark:text-white transition-colors duration-300">{children}</div>
  );
}
