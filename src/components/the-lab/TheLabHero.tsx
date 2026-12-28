// Top destination header containing dynamically fetched Unsplash banners.
import React from 'react';

import { formatTitleCase } from "@/components/pdf/utils";

interface TheLabHeroProps {
  itinerary: any;
  title?: string;
}

const TheLabHero = React.memo(function TheLabHero({ itinerary, title }: TheLabHeroProps) {
  if (!itinerary || !itinerary.itinerary || itinerary.itinerary.length === 0) return null;

  const displayTitle = title || itinerary?.title || itinerary?.tripTitle || formatTitleCase(itinerary.itinerary[0]?.areaFocus?.split(',')[0] || "Overview");

  return (
    <div className="relative rounded-xl sm:rounded-2xl overflow-hidden h-24 sm:h-28 md:h-32 shadow-xl group border border-white/10 mb-3.5 sm:mb-4">
      <img
        src={(itinerary.itinerary[0] as any)?.imageUrl || "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?q=80&w=2000&auto=format&fit=crop"}
        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 brightness-[0.5]"
        alt="Destination"
      />
      <div className="absolute inset-0 bg-background/40"></div>

      <div className="absolute bottom-3 sm:bottom-4 left-3.5 sm:left-5 right-3.5 sm:right-5 text-white">
        <div className="flex items-center gap-2 mb-1">
          <span className="aurora-gradient text-[8px] font-black px-2 sm:px-2.5 py-0.5 rounded-full uppercase tracking-widest shadow-lg">Active Journey</span>
        </div>
        <h2 className="font-extrabold tracking-tight truncate" style={{ fontSize: 'clamp(1rem, 1.8vw, 1.375rem)' }} title={displayTitle}>
          Destination Overview: <span className="text-gradient">{displayTitle}</span>
        </h2>
      </div>
    </div>
  );
});

export default TheLabHero;


