"use client";

import React from "react";
import dynamic from "next/dynamic";
import { ViewportLazy } from "@/components/ui/viewport-lazy";

const ProblemsBento = dynamic(() =>
  import("@/components/ui/problems-bento").then((m) => m.ProblemsBento)
);
const Skiper31 = dynamic(() =>
  import("@/components/ui/text-scroll-animation").then((m) => m.Skiper31)
);
const CuratedItineraries = dynamic(
  () => import("@/components/sections/curated-itineraries")
);
const CleanTestimonialDemo = dynamic(() =>
  import("@/components/sections/clean-testimonial-demo").then(
    (m) => m.CleanTestimonialDemo
  )
);
const Contact = dynamic(() => import("@/components/sections/contact"));
const HeroWithMarquee = dynamic(() =>
  import("@/components/ui/cta-with-marquee").then((m) => m.HeroWithMarquee)
);

export function LazyProblemsBento() {
  return (
    <ViewportLazy minHeightClass="min-h-[820px]">
      <ProblemsBento />
    </ViewportLazy>
  );
}

export function LazySkiper31({ customText }: { customText: string }) {
  return (
    <ViewportLazy minHeightClass="min-h-[260px] h-[45vh]">
      <Skiper31 customText={customText} />
    </ViewportLazy>
  );
}

export function LazyCuratedItineraries() {
  return (
    <ViewportLazy anchorId="curated" minHeightClass="min-h-[760px]">
      <CuratedItineraries />
    </ViewportLazy>
  );
}

export function LazyCleanTestimonialDemo() {
  return (
    <ViewportLazy anchorId="testimonials" minHeightClass="min-h-[520px]">
      <CleanTestimonialDemo />
    </ViewportLazy>
  );
}

export function LazyContact() {
  return (
    <ViewportLazy anchorId="contact" minHeightClass="min-h-[680px]">
      <Contact />
    </ViewportLazy>
  );
}

export function LazyHeroWithMarquee() {
  return (
    <ViewportLazy minHeightClass="min-h-[640px]">
      <HeroWithMarquee />
    </ViewportLazy>
  );
}
