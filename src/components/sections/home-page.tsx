import React from "react";
import Link from "next/link";
import {
  Clock,
  Zap,
  Calculator,
  ChevronRight,
  Timer,
  Layers,
  FileSpreadsheet,
  FileX2,
  History,
  FileCheck,
  Move,
  Send,
  Percent,
} from "@/components/icons";
import MotionButton from "@/components/ui/motion-button";
import { Separator } from "@/components/ui/separator";
import { BoardingPassCalculatorSection } from "@/components/sections/boarding-pass-calculator";
import { RoiCounter } from "@/components/sections/roi-counter";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import {
  LazyProblemsBento,
  LazySkiper31,
  LazyCuratedItineraries,
  LazyCleanTestimonialDemo,
  LazyContact,
  LazyHeroWithMarquee,
} from "@/components/sections/home-lazy-sections";

const MARQUEE_ITEMS = [
  "no more #REF!",
  "no more 1am PDFs",
  "no more retyping prices",
  "no more five tabs open",
  'no more "final_v3_ACTUAL"',
  "no more copy-paste from emails",
  "no more missed markups",
];

const PAIN_STATS = [
  {
    icon: <Clock className="w-4 h-4 text-[#71717A]" />,
    stat: "From 4 hours",
    label: "down to 90 seconds per quote",
  },
  {
    icon: <Calculator className="w-4 h-4 text-[#71717A]" />,
    stat: "Zero",
    label: "calculation mistakes on markups",
  },
  {
    icon: <Zap className="w-4 h-4 text-[#71717A]" />,
    stat: "Clients",
    label: "can view & approve on their phones",
  },
];

const WITHOUT_ITEMS = [
  {
    text: "15 open browser tabs searching routes & hotels",
    icon: <Layers className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Typing day-by-day schedules manually in Word or Canva",
    icon: <FileX2 className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Stressed over Excel math for adult vs. kid markups",
    icon: <Percent className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Unformatted PDFs that make clients bargain over prices",
    icon: <FileSpreadsheet className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "2 hours lost every time a client asks to change a single day",
    icon: <History className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
];

const WITH_ITEMS = [
  {
    text: "Type cities & dates — full route appears in 1 click",
    icon: <Zap className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Live drag-and-drop: swap any day or hotel in 5 seconds",
    icon: <Move className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Set markup once — costs auto-split for adult, child, infant",
    icon: <Calculator className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Clean magazine-style proposal with your logo, ready to send",
    icon: <FileCheck className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
  {
    text: "Send updated quote while the client is still on the phone",
    icon: <Send className="size-3.5 text-slate-600 dark:text-zinc-400" />,
  },
];

const ROI_STATS = [
  {
    value: 85,
    suffix: "%",
    label: "Less time spent building a single quote",
  },
  {
    value: 3,
    suffix: "x",
    label: "More proposals sent per week",
  },
  {
    value: 4,
    suffix: ".9 / 5",
    label: "Client satisfaction with proposals",
  },
  {
    value: 0,
    suffix: " mistakes",
    label: "Pricing errors since switching",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#EFECE5] dark:bg-[#020205] text-slate-900 dark:text-white overflow-x-clip">
      {/* Ambient glows — pure radial gradients avoid GPU blur-filter rasterization */}
      <div className="fixed inset-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-[280px] left-1/2 -translate-x-1/2 w-[1100px] h-[780px] dark:opacity-50"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(249, 115, 22, 0.09) 0%, rgba(249, 115, 22, 0) 65%)",
          }}
        />
        <div
          className="absolute top-[52%] -right-[220px] w-[780px] h-[780px] dark:opacity-70"
          style={{
            background:
              "radial-gradient(circle, rgba(99, 102, 241, 0.07) 0%, rgba(99, 102, 241, 0) 68%)",
          }}
        />
        <div
          className="absolute top-[28%] -left-[220px] w-[680px] h-[680px] dark:opacity-65"
          style={{
            background:
              "radial-gradient(circle, rgba(139, 92, 246, 0.06) 0%, rgba(139, 92, 246, 0) 68%)",
          }}
        />
      </div>

      {/* ── HERO (Server-rendered at opacity: 1 for instant LCP, compositor-only slide) ── */}
      <section className="relative pt-28 pb-24 px-4 md:px-8 flex flex-col items-center text-center max-w-5xl mx-auto">
        <h1 className="wl-hero-slide text-4xl md:text-6xl lg:text-7xl font-black tracking-tight leading-tight mb-6 text-slate-900 dark:text-white">
          Stop Losing{" "}
          <span className="text-slate-500 dark:text-[#71717A]">
            4 Hours
          </span>{" "}
          on a Quote <br className="hidden md:block" />
          Just to Get{" "}
          <span className="text-slate-500 dark:text-zinc-500 italic font-medium">
            ghosted.
          </span>
        </h1>

        <p className="wl-hero-slide text-slate-600 dark:text-zinc-400 text-base md:text-xl leading-relaxed max-w-3xl mb-10">
          Built by people who know how hard travel agency life is
        </p>

        <div className="wl-hero-rise-1 flex flex-col sm:flex-row items-center gap-3 sm:gap-4 mb-12 sm:mb-16 w-full sm:w-auto px-2 sm:px-0">
          <Link href="/auth/signup" prefetch={false} className="w-full sm:w-auto flex justify-center">
            <MotionButton label="Start Creating Quotes Free" classes="w-full max-w-xs sm:w-72" />
          </Link>
          <Link href="#comparison">
            <button className="h-14 px-7 rounded-full font-semibold text-base border border-slate-300 dark:border-white/20 bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 hover:border-slate-400 dark:hover:border-white/40 text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white transition-colors duration-200 flex items-center gap-3 shadow-sm hover:shadow-md dark:hover:shadow-white/5">
              See How It Works
              <ChevronRight className="w-4 h-4 opacity-70" />
            </button>
          </Link>
        </div>

        {/* Pain stat pills */}
        <div className="wl-hero-rise-2 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl">
          {PAIN_STATS.map((stat, i) => (
            <div
              key={i}
              className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] shadow-sm dark:shadow-none text-left"
            >
              <div className="mt-0.5 p-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.06]">
                {stat.icon}
              </div>
              <div>
                <p className="text-slate-900 dark:text-white font-bold text-sm">{stat.stat}</p>
                <p className="text-slate-500 dark:text-zinc-500 text-xs leading-snug mt-0.5">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── MARQUEE ── */}
      <div className="bg-amber-500/5 dark:bg-[#020205] border-y border-amber-500/20 dark:border-amber-500/12 overflow-hidden">
        <div className="wl-marquee-track flex w-max py-3">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((t, i) => (
            <span
              key={i}
              aria-hidden={i >= MARQUEE_ITEMS.length}
              className="font-mono text-xs text-slate-600 dark:text-[#5E6680] whitespace-nowrap mr-7 flex items-center"
            >
              {t}
              <span className="text-amber-500 ml-7">·</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── BOARDING PASS CALCULATOR ── */}
      <section className="py-24 px-4 md:px-8 relative">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal className="text-center mb-12">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 dark:text-zinc-500 mb-3">
              Do The Math Yourself
            </p>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
              See how many hours{" "}
              <span className="text-slate-500 dark:text-[#71717A]">
                you get back
              </span>
            </h2>
            <p className="text-slate-600 dark:text-zinc-500 text-sm md:text-base mt-4 max-w-xl mx-auto">
              Drag the slider to match your workload. Every number is your own — not ours.
            </p>
          </ScrollReveal>

          <ScrollReveal delayMs={80}>
            <BoardingPassCalculatorSection />
          </ScrollReveal>
        </div>
      </section>

      {/* ── COMPARISON ── */}
      <section id="comparison" className="py-24 px-4 md:px-8 relative scroll-mt-20">
        <div className="max-w-6xl mx-auto">
          <ScrollReveal className="text-center mb-14">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 dark:text-zinc-500 mb-3">
              The Reality Check
            </p>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
              Your day{" "}
              <span className="text-slate-600 dark:text-zinc-500 line-through">without</span>{" "}
              vs.{" "}
              <span className="text-slate-500 dark:text-[#71717A]">with</span>{" "}
              WanderLabs
            </h2>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* WITHOUT */}
            <ScrollReveal variant="left" className="h-full">
            <div className="rounded-3xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-zinc-900/60 shadow-xl dark:shadow-none overflow-hidden relative h-full flex flex-col justify-between">
              <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-slate-200 dark:via-zinc-700/40 to-transparent" />

              <div>
                <div className="p-5 sm:p-8 pb-4 sm:pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                      Without WanderLabs
                    </h3>
                    <span className="text-slate-500 dark:text-zinc-500 text-xs font-bold uppercase tracking-wider">
                      STRESSFUL DAY
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-zinc-400 text-xs mt-2.5">
                    Common friction points travel agents encounter with manual Word, Canva &amp; Excel.
                  </p>
                </div>

                <div className="px-5 sm:px-8">
                  <Separator className="bg-slate-200 dark:bg-zinc-800" />
                </div>

                <div className="p-5 sm:p-8 pt-4 sm:pt-5 pb-5 sm:pb-6">
                  <ul className="space-y-3.5">
                    {WITHOUT_ITEMS.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-3 text-sm text-slate-600 dark:text-zinc-400 leading-snug"
                      >
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800/80 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700/50">
                          {item.icon}
                        </span>
                        <span className="text-slate-800 dark:text-zinc-300 pt-0.5">{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-5 sm:p-8 pt-0 border-t border-slate-200 dark:border-zinc-800 flex flex-col items-start bg-slate-50/80 dark:bg-zinc-900/30">
                <div className="pt-4 w-full">
                  <p className="text-slate-800 dark:text-zinc-300 text-sm font-semibold flex items-center gap-2">
                    <Timer className="size-4 text-slate-600 dark:text-zinc-400 shrink-0" />
                    Time wasted: ~4 hours per quote
                  </p>
                  <p className="text-slate-600 dark:text-zinc-400 text-xs mt-1">
                    If you handle 5 clients a week, that&apos;s 20 hours gone — every single week.
                  </p>
                </div>
              </div>
            </div>
            </ScrollReveal>

            {/* WITH */}
            <ScrollReveal variant="right" delayMs={80} className="h-full">
            <div className="rounded-3xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-zinc-900/60 shadow-xl dark:shadow-none overflow-hidden relative h-full flex flex-col justify-between">
              <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-slate-200 dark:via-zinc-700/40 to-transparent" />

              <div>
                <div className="p-5 sm:p-8 pb-4 sm:pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                      <span>With WanderLabs</span>
                    </h3>
                    <span className="text-slate-500 dark:text-[#71717A] text-xs font-black uppercase tracking-wider">
                      RECOMMENDED
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-zinc-400 text-xs mt-2.5">
                    Everything your agency needs to create and close quotes in seconds.
                  </p>
                </div>

                <div className="px-5 sm:px-8">
                  <Separator className="bg-slate-200 dark:bg-zinc-800" />
                </div>

                <div className="p-5 sm:p-8 pt-4 sm:pt-5 pb-5 sm:pb-6">
                  <ul className="space-y-3.5">
                    {WITH_ITEMS.map((item, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-3 text-sm text-slate-600 dark:text-zinc-400 leading-snug"
                      >
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800/80 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700/50">
                          {item.icon}
                        </span>
                        <span className="text-slate-800 dark:text-zinc-300 pt-0.5">{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-5 sm:p-8 pt-0 border-t border-slate-200 dark:border-zinc-800 flex flex-col items-start bg-slate-50/80 dark:bg-zinc-900/30">
                <div className="pt-4 w-full">
                  <p className="text-slate-800 dark:text-zinc-300 text-sm font-semibold flex items-center gap-2">
                    <Clock className="size-4 text-slate-600 dark:text-zinc-400 shrink-0" />
                    Time saved: 18 hours per week
                  </p>
                  <p className="text-slate-600 dark:text-zinc-400 text-xs mt-1">
                    Use that time to call more clients, close more trips, and grow your agency.
                  </p>
                </div>
              </div>
            </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ── 4 PROBLEM CARDS (lazy-mounted on scroll) ── */}
      <LazyProblemsBento />

      {/* ── ROI MATH ── */}
      <section className="py-24 px-4 md:px-8 relative">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal className="text-center mb-14">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 dark:text-zinc-500 mb-3">
              The Numbers Don&apos;t Lie
            </p>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
              What agents actually see{" "}
              <span className="text-slate-500 dark:text-[#71717A]">
                after switching
              </span>
            </h2>
          </ScrollReveal>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-12">
            {ROI_STATS.map((item, i) => (
              <ScrollReveal
                key={i}
                variant="scale"
                delayMs={i * 75}
                className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] text-center shadow-md dark:shadow-none min-w-0"
              >
                <p className="text-3xl sm:text-4xl md:text-5xl font-black mb-1.5 sm:mb-2 break-words text-slate-700 dark:text-[#71717A]">
                  <RoiCounter to={item.value} suffix={item.suffix} duration={1.4} />
                </p>
                <p className="text-slate-600 dark:text-zinc-500 text-xs leading-snug">{item.label}</p>
              </ScrollReveal>
            ))}
          </div>
        </div>

        {/* ── SEAMLESS TEXT SCROLL ANIMATION (lazy-mounted) ── */}
        <LazySkiper31 customText={"JUST ONE CLOSED CLIENT REPAYS\nWANDERLABS"} />
      </section>

      {/* ── ITINERARY FORMATS (lazy-mounted) ── */}
      <LazyCuratedItineraries />

      {/* ── TESTIMONIALS (lazy-mounted) ── */}
      <LazyCleanTestimonialDemo />

      {/* ── SUPPORT & FEEDBACK (lazy-mounted) ── */}
      <LazyContact />

      {/* ── CLOSING CTA WITH MARQUEE ITINERARY FORMATS (lazy-mounted) ── */}
      <LazyHeroWithMarquee />
    </div>
  );
}
