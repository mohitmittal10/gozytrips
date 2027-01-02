"use client";

import { cn } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { ReactNode, useEffect, useRef, useState } from "react";
import MotionButton from "@/components/ui/motion-button";
import { Check } from "@/components/icons";

interface MarqueeProps {
  children: ReactNode;
  pauseOnHover?: boolean;
  reverse?: boolean;
  className?: string;
  speed?: number;
  running?: boolean;
}

export function Marquee({
  children,
  pauseOnHover = false,
  reverse = false,
  className,
  speed = 35,
  running = true,
}: MarqueeProps) {
  const playState = running ? "running" : "paused";

  return (
    <div
      className={cn(
        "group flex overflow-hidden [--gap:1rem] [gap:var(--gap)]",
        className
      )}
      style={
        {
          "--duration": `${speed}s`,
        } as React.CSSProperties
      }
    >
      <div
        className={cn(
          "flex min-w-full shrink-0 items-center justify-around gap-[var(--gap)] animate-marquee",
          reverse && "[animation-direction:reverse]",
          pauseOnHover && "group-hover:[animation-play-state:paused]"
        )}
        style={{ animationPlayState: playState }}
      >
        {children}
      </div>
      <div
        className={cn(
          "flex min-w-full shrink-0 items-center justify-around gap-[var(--gap)] animate-marquee",
          reverse && "[animation-direction:reverse]",
          pauseOnHover && "group-hover:[animation-play-state:paused]"
        )}
        style={{ animationPlayState: playState }}
        aria-hidden="true"
      >
        {children}
      </div>
    </div>
  );
}

// Itinerary format images from home page & public directory
const itineraryImagesRow1 = [
  { src: "/dark.png", alt: "Dark Theme Itinerary" },
  { src: "/editorial.png", alt: "Editorial Layout Itinerary" },
  { src: "/minimalist.png", alt: "Minimalist Style Itinerary" },
  { src: "/image/home/1.0.1.jpg", alt: "Custom Travel Itinerary" },
  { src: "/image/home/0.0.1.jpg", alt: "Day Timeline View" },
];

const itineraryImagesRow2 = [
  { src: "/image/home/1.0.2.jpg", alt: "Flight & Hotel Breakdown" },
  { src: "/image/home/2.0.1.jpg", alt: "Price Breakdown Table" },
  { src: "/image/home/screen0.3.jpg", alt: "Interactive Web Proposal" },
  { src: "/image/home/screen2.2.png", alt: "Client Proposal View" },
  { src: "/dark.png", alt: "Dark PDF Format" },
];

export function ScrambleButton({
  label = "Create Your First Free Itinerary",
  href = "/auth/signup",
}: {
  label?: string;
  href?: string;
}) {
  const [displayText, setDisplayText] = useState(label);
  const [isScrambling, setIsScrambling] = useState(false);
  const originalText = label;
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";

  const scramble = () => {
    if (isScrambling) return;
    setIsScrambling(true);

    let iteration = 0;
    const maxIterations = originalText.length;

    const interval = setInterval(() => {
      setDisplayText(() =>
        originalText
          .split("")
          .map((letter, index) => {
            if (index < iteration) {
              return originalText[index];
            }
            return chars[Math.floor(Math.random() * chars.length)];
          })
          .join("")
      );

      if (iteration >= maxIterations) {
        clearInterval(interval);
        setIsScrambling(false);
      }

      iteration += 1 / 3;
    }, 30);
  };

  return (
    <Link href={href} prefetch={false}>
      <button
        onMouseEnter={scramble}
        className="px-8 py-4 bg-orange-500 text-white rounded-full font-bold text-base shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40 hover:scale-[1.02] active:scale-[0.98] transition-all"
      >
        {displayText}
      </button>
    </Link>
  );
}

export function HeroWithMarquee() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={sectionRef}
      className="w-full bg-[#EFECE5] dark:bg-[#020205] text-slate-900 dark:text-white py-12 sm:py-16 lg:py-24 overflow-hidden relative transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          {/* Left Content */}
          <div className="space-y-6 min-w-0">
            <p className="text-xs font-black uppercase tracking-[0.25em] sm:tracking-[0.3em] text-slate-500 dark:text-[#71717A]">
              Upgrade Your Travel Agency
            </p>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight leading-tight text-slate-900 dark:text-white">
              Time to upgrade your agency.{" "}
              <span className="text-slate-500 dark:text-[#71717A]">
                Create quotes 10x faster.
              </span>
            </h2>
            <p className="text-slate-600 dark:text-zinc-400 text-base md:text-lg max-w-xl">
              Your competitors are already replying faster with AI-powered, beautiful proposal formats that close clients instantly.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <Link href="/auth/signup" prefetch={false} className="w-full sm:w-auto">
                <MotionButton label="Create Your First Free Itinerary" classes="w-full sm:w-[22rem]" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-slate-600 dark:text-zinc-400">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                No credit card required
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                Your client data is 100% private
              </span>
            </div>
          </div>

          {/* Right Marquee Grid showing Mixed Itinerary Photos */}
          <div className="space-y-4 overflow-hidden relative rounded-3xl p-2 bg-transparent">
            <Marquee speed={30} reverse running={inView} className="[--gap:1rem]">
              {itineraryImagesRow1.map((item, idx) => (
                <div
                  key={idx}
                  className="relative w-52 h-72 sm:w-60 sm:h-80 rounded-2xl overflow-hidden flex-shrink-0 group transition-transform duration-300 hover:scale-[1.03]"
                >
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    loading="lazy"
                    sizes="(max-width: 640px) 208px, 240px"
                    className="object-cover object-top"
                  />
                </div>
              ))}
            </Marquee>

            <Marquee speed={30} running={inView} className="[--gap:1rem]">
              {itineraryImagesRow2.map((item, idx) => (
                <div
                  key={idx}
                  className="relative w-52 h-72 sm:w-60 sm:h-80 rounded-2xl overflow-hidden flex-shrink-0 group transition-transform duration-300 hover:scale-[1.03]"
                >
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    loading="lazy"
                    sizes="(max-width: 640px) 208px, 240px"
                    className="object-cover object-top"
                  />
                </div>
              ))}
            </Marquee>

          </div>
        </div>
      </div>
    </div>
  );
}

export default HeroWithMarquee;
