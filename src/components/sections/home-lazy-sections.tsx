"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { ViewportLazy } from "@/components/ui/viewport-lazy";

const BentoFallback = () => (
  <div className="min-h-[820px]" aria-hidden="true" />
);
const SkiperFallback = () => (
  <div className="min-h-[260px] h-[45vh]" aria-hidden="true" />
);
const CuratedFallback = () => (
  <div className="min-h-[760px]" aria-hidden="true" />
);
const TestimonialFallback = () => (
  <div className="min-h-[520px]" aria-hidden="true" />
);
const ContactFallback = () => (
  <div className="min-h-[680px]" aria-hidden="true" />
);
const MarqueeFallback = () => (
  <div className="min-h-[640px]" aria-hidden="true" />
);

// Every dynamic() import specifies its own `loading` fallback AND sits inside a
// local <Suspense> boundary so resolving a chunk while scrolling NEVER bubbles
// up to src/app/loading.tsx (which covers the whole viewport with a black spinner).
const ProblemsBento = dynamic(
  () => import("@/components/ui/problems-bento").then((m) => m.ProblemsBento),
  { ssr: false, loading: BentoFallback }
);
const Skiper31 = dynamic(
  () =>
    import("@/components/ui/text-scroll-animation").then((m) => m.Skiper31),
  { ssr: false, loading: SkiperFallback }
);
const CuratedItineraries = dynamic(
  () => import("@/components/sections/curated-itineraries"),
  { ssr: false, loading: CuratedFallback }
);
const CleanTestimonialDemo = dynamic(
  () =>
    import("@/components/sections/clean-testimonial-demo").then(
      (m) => m.CleanTestimonialDemo
    ),
  { ssr: false, loading: TestimonialFallback }
);
const Contact = dynamic(() => import("@/components/sections/contact"), {
  ssr: false,
  loading: ContactFallback,
});
const HeroWithMarquee = dynamic(
  () =>
    import("@/components/ui/cta-with-marquee").then((m) => m.HeroWithMarquee),
  { ssr: false, loading: MarqueeFallback }
);

export function LazyProblemsBento() {
  return (
    <ViewportLazy minHeightClass="min-h-[820px]" rootMargin="650px 0px">
      <Suspense fallback={<BentoFallback />}>
        <ProblemsBento />
      </Suspense>
    </ViewportLazy>
  );
}

export function LazySkiper31({ customText }: { customText: string }) {
  return (
    <ViewportLazy minHeightClass="min-h-[260px] h-[45vh]" rootMargin="650px 0px">
      <Suspense fallback={<SkiperFallback />}>
        <Skiper31 customText={customText} />
      </Suspense>
    </ViewportLazy>
  );
}

export function LazyCuratedItineraries() {
  return (
    <ViewportLazy
      anchorId="curated"
      minHeightClass="min-h-[760px]"
      rootMargin="650px 0px"
    >
      <Suspense fallback={<CuratedFallback />}>
        <CuratedItineraries />
      </Suspense>
    </ViewportLazy>
  );
}

export function LazyCleanTestimonialDemo() {
  return (
    <ViewportLazy
      anchorId="testimonials"
      minHeightClass="min-h-[520px]"
      rootMargin="650px 0px"
    >
      <Suspense fallback={<TestimonialFallback />}>
        <CleanTestimonialDemo />
      </Suspense>
    </ViewportLazy>
  );
}

export function LazyContact() {
  return (
    <ViewportLazy
      anchorId="contact"
      minHeightClass="min-h-[680px]"
      rootMargin="650px 0px"
    >
      <Suspense fallback={<ContactFallback />}>
        <Contact />
      </Suspense>
    </ViewportLazy>
  );
}

export function LazyHeroWithMarquee() {
  return (
    <ViewportLazy minHeightClass="min-h-[640px]" rootMargin="650px 0px">
      <Suspense fallback={<MarqueeFallback />}>
        <HeroWithMarquee />
      </Suspense>
    </ViewportLazy>
  );
}
