"use client";

import * as React from "react";
import { motion, AnimatePresence, PanInfo } from "framer-motion";
import { ChevronLeft, ChevronRight, ArrowRight } from "@/components/icons";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type FocusRailItem = {
    id: string | number;
    title: string;
    description?: string;
    imageSrc: string;
    href?: string;
    meta?: string;
};

interface FocusRailProps {
    items: FocusRailItem[];
    initialIndex?: number;
    loop?: boolean;
    autoPlay?: boolean;
    interval?: number;
    className?: string;
}

const BASE_SPRING = {
    type: "spring",
    stiffness: 300,
    damping: 30,
    mass: 1,
} as const;

const TAP_SPRING = {
    type: "spring",
    stiffness: 450,
    damping: 18,
    mass: 1,
} as const;

const SLIDE_TINTS = [
    "radial-gradient(ellipse at 50% 45%, rgba(99, 102, 241, 0.20) 0%, rgba(15, 23, 42, 0.08) 45%, transparent 72%)",
    "radial-gradient(ellipse at 50% 45%, rgba(249, 115, 22, 0.18) 0%, rgba(168, 85, 247, 0.08) 45%, transparent 72%)",
    "radial-gradient(ellipse at 50% 45%, rgba(16, 185, 129, 0.16) 0%, rgba(56, 189, 248, 0.08) 45%, transparent 72%)",
];

function shortestOffset(itemIdx: number, active: number, count: number): number {
    let offset = itemIdx - active;
    const half = count / 2;
    if (offset > half) offset -= count;
    if (offset < -half) offset += count;
    return offset;
}

export function FocusRail({
    items,
    initialIndex = 0,
    loop = true,
    autoPlay = false,
    interval = 4000,
    className,
}: FocusRailProps) {
    const count = items.length;
    const rootRef = React.useRef<HTMLDivElement>(null);

    const [active, setActive] = React.useState(() =>
        Math.max(0, Math.min(count - 1, initialIndex))
    );
    const [isHovering, setIsHovering] = React.useState(false);
    const [isInView, setIsInView] = React.useState(false);
    const lastWheelTime = React.useRef<number>(0);

    const activeItem = items[active];

    const handlePrev = React.useCallback(() => {
        setActive((p) => {
            if (!loop && p === 0) return p;
            return (p - 1 + count) % count;
        });
    }, [loop, count]);

    const handleNext = React.useCallback(() => {
        setActive((p) => {
            if (!loop && p === count - 1) return p;
            return (p + 1) % count;
        });
    }, [loop, count]);

    // Pause autoplay when scrolled off-screen so low-end devices don't animate invisibly.
    React.useEffect(() => {
        const el = rootRef.current;
        if (!el || typeof IntersectionObserver === "undefined") {
            setIsInView(true);
            return;
        }
        const observer = new IntersectionObserver(
            ([entry]) => setIsInView(entry.isIntersecting),
            { threshold: 0.1 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    React.useEffect(() => {
        if (!autoPlay || isHovering || !isInView) return;
        const prefersReducedMotion =
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (prefersReducedMotion) return;

        const timer = setInterval(() => {
            if (!document.hidden) handleNext();
        }, interval);
        return () => clearInterval(timer);
    }, [autoPlay, isHovering, isInView, handleNext, interval]);

    const onWheel = React.useCallback(
        (e: React.WheelEvent) => {
            const now = Date.now();
            if (now - lastWheelTime.current < 400) return;
            const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
            const delta = isHorizontal ? e.deltaX : e.deltaY;
            if (Math.abs(delta) > 20) {
                if (delta > 0) handleNext();
                else handlePrev();
                lastWheelTime.current = now;
            }
        },
        [handleNext, handlePrev]
    );

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowLeft") handlePrev();
        if (e.key === "ArrowRight") handleNext();
    };

    const onDragEnd = React.useCallback(
        (_e: MouseEvent | TouchEvent | PointerEvent, { offset, velocity }: PanInfo) => {
            const swipe = Math.abs(offset.x) * velocity.x;
            if (swipe < -10000) handleNext();
            else if (swipe > 10000) handlePrev();
        },
        [handleNext, handlePrev]
    );

    return (
        <div
            ref={rootRef}
            className={cn(
                "group relative flex h-auto py-24 md:py-32 w-full flex-col overflow-hidden bg-slate-100 dark:bg-black text-slate-900 dark:text-white outline-none select-none transition-colors duration-300",
                className
            )}
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onWheel={onWheel}
        >
            {/* Lightweight radial-gradient ambient backdrop (no full-bleed blur-[48px] images) */}
            <div className="absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
                {items.map((item, i) => (
                    <div
                        key={item.id}
                        className="absolute inset-0 transition-opacity duration-700 ease-out"
                        style={{
                            opacity: i === active ? 1 : 0,
                            background: SLIDE_TINTS[i % SLIDE_TINTS.length],
                        }}
                    />
                ))}
                <div
                    className="absolute top-[-10%] left-[-5%] w-[520px] h-[520px]"
                    style={{
                        background:
                            "radial-gradient(circle, rgba(147, 51, 234, 0.08) 0%, rgba(147, 51, 234, 0) 70%)",
                    }}
                />
                <div
                    className="absolute bottom-[-10%] right-[-5%] w-[520px] h-[520px]"
                    style={{
                        background:
                            "radial-gradient(circle, rgba(79, 70, 229, 0.08) 0%, rgba(79, 70, 229, 0) 70%)",
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-100 via-slate-100/40 dark:from-black dark:via-black/40 to-transparent" />
            </div>

            {/* Main Stage */}
            <div className="relative z-10 flex flex-1 flex-col justify-center px-4 md:px-8">
                <motion.div
                    className="relative mx-auto flex h-[360px] w-full max-w-6xl items-center justify-center perspective-[1200px] cursor-grab active:cursor-grabbing"
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.2}
                    onDragEnd={onDragEnd}
                >
                    {items.map((item, itemIdx) => {
                        const offset = shortestOffset(itemIdx, active, count);
                        const isCenter = offset === 0;
                        const dist = Math.abs(offset);

                        return (
                            <motion.div
                                key={item.id}
                                className={cn(
                                    "absolute w-[260px] md:w-[320px] lg:w-[400px] h-[300px] rounded-[32px] border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900/90 shadow-xl dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] overflow-hidden",
                                    isCenter
                                        ? "z-20 ring-1 ring-slate-300 dark:ring-white/20 shadow-2xl"
                                        : "z-10"
                                )}
                                initial={false}
                                animate={{
                                    x: offset * 320,
                                    z: -dist * 180,
                                    scale: isCenter ? 1 : 0.85,
                                    rotateY: offset * -20,
                                    opacity: isCenter ? 1 : Math.max(0.3, 1 - dist * 0.45),
                                }}
                                transition={{
                                    x: BASE_SPRING,
                                    z: BASE_SPRING,
                                    rotateY: BASE_SPRING,
                                    opacity: BASE_SPRING,
                                    scale: TAP_SPRING,
                                }}
                                onClick={() => {
                                    if (!isCenter) setActive(itemIdx);
                                }}
                            >
                                <div className="absolute inset-2 overflow-hidden rounded-[24px] bg-slate-900/10 dark:bg-black/40 border border-slate-200 dark:border-white/10">
                                    <Image
                                        src={item.imageSrc}
                                        alt={item.title}
                                        fill
                                        loading="lazy"
                                        sizes="(max-width: 768px) 260px, (max-width: 1024px) 320px, 400px"
                                        className={cn(
                                            "object-cover transition-opacity duration-300 pointer-events-none",
                                            isCenter ? "opacity-100" : "opacity-60"
                                        )}
                                    />
                                </div>
                                <div className="absolute inset-0 rounded-[32px] bg-gradient-to-br from-white/20 dark:from-white/10 via-transparent to-black/15 dark:to-black/30 pointer-events-none" />
                            </motion.div>
                        );
                    })}
                </motion.div>

                {/* Info & Controls */}
                <div className="mx-auto mt-8 sm:mt-12 flex w-full max-w-4xl flex-col items-center justify-between gap-6 md:flex-row pointer-events-auto">
                    <div className="flex flex-1 flex-col items-center text-center md:items-start md:text-left min-h-[140px] sm:min-h-[160px] justify-center w-full">
                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeItem.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ duration: 0.25 }}
                                className="w-full md:w-auto space-y-2.5 sm:space-y-3 rounded-3xl bg-white dark:bg-zinc-900/80 p-5 sm:p-6 border border-slate-200 dark:border-white/10 shadow-xl dark:shadow-[0_16px_32px_rgba(0,0,0,0.4)]"
                            >
                                {activeItem.meta && (
                                    <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/10 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                                        {activeItem.meta}
                                    </span>
                                )}
                                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight md:text-4xl text-slate-900 dark:text-white">
                                    {activeItem.title}
                                </h2>
                                {activeItem.description && (
                                    <p className="max-w-md mx-auto md:mx-0 text-sm sm:text-base text-slate-600 dark:text-neutral-400">
                                        {activeItem.description}
                                    </p>
                                )}
                            </motion.div>
                        </AnimatePresence>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                        <div className="flex items-center gap-1 rounded-full bg-white dark:bg-zinc-900/80 p-1.5 ring-1 ring-slate-200 dark:ring-white/10 shadow-md dark:shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
                            <button
                                onClick={handlePrev}
                                className="rounded-full p-3 text-slate-600 dark:text-neutral-400 transition hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white active:scale-95"
                                aria-label="Previous"
                            >
                                <ChevronLeft className="h-5 w-5" />
                            </button>
                            <span className="min-w-[40px] text-center text-xs font-mono text-slate-500 dark:text-neutral-500 tabular-nums">
                                {active + 1} / {count}
                            </span>
                            <button
                                onClick={handleNext}
                                className="rounded-full p-3 text-slate-600 dark:text-neutral-400 transition hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white active:scale-95"
                                aria-label="Next"
                            >
                                <ChevronRight className="h-5 w-5" />
                            </button>
                        </div>

                        {activeItem.href && (
                            <Link
                                href={activeItem.href}
                                className="group flex items-center gap-2 rounded-full bg-slate-900 dark:bg-white/10 px-6 py-3.5 text-sm font-semibold text-white border border-slate-700 dark:border-white/10 shadow-lg md:shadow-[0_8px_32px_rgba(0,0,0,0.4)] transition-all hover:bg-slate-800 dark:hover:bg-white/20 hover:scale-105 active:scale-95"
                            >
                                Explore
                                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
