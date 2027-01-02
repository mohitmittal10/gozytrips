"use client";

import type React from "react";
import { useState, useCallback, useRef, useSyncExternalStore } from "react";
import Image from "next/image";
import { motion, useMotionValue, useSpring, AnimatePresence } from "framer-motion";

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

function subscribeFinePointer(callback: () => void) {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return () => {};
    }
    const mq = window.matchMedia(FINE_POINTER_QUERY);
    mq.addEventListener?.("change", callback);
    return () => mq.removeEventListener?.("change", callback);
}

function getFinePointerSnapshot() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia(FINE_POINTER_QUERY).matches;
}

function getFinePointerServerSnapshot() {
    return false;
}

const testimonials = [
    {
        quote: "The attention to detail in their itineraries is unmatched. Every destination feels intentionally chosen.",
        author: "Sarah Chen",
        role: "Adventure Traveler",
        company: "Frequent Flyer",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=75&w=160&auto=format&fit=crop",
    },
    {
        quote: "Finally, a platform that understands that simplicity is the ultimate sophistication in travel planning.",
        author: "Marcus Webb",
        role: "Digital Nomad",
        company: "Remote Life",
        avatar: "https://images.unsplash.com/photo-1599566150163-29194dcaad36?q=75&w=160&auto=format&fit=crop",
    },
    {
        quote: "This service redefined our entire approach to exploring new cities.",
        author: "Elena Frost",
        role: "Family Vacation Planner",
        company: "The Frosts",
        avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?q=75&w=160&auto=format&fit=crop",
    },
];

function SplitText({ text }: { text: string }) {
    const words = text.split(" ");

    return (
        <span className="inline">
            {words.map((word, i) => (
                <motion.span
                    key={i}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                        duration: 0.3,
                        delay: i * 0.02,
                        ease: [0.22, 1, 0.36, 1],
                    }}
                    className="inline-block mr-[0.25em]"
                >
                    {word}
                </motion.span>
            ))}
        </span>
    );
}

export function Testimonial() {
    const [activeIndex, setActiveIndex] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const hasFinePointer = useSyncExternalStore(
        subscribeFinePointer,
        getFinePointerSnapshot,
        getFinePointerServerSnapshot
    );
    const containerRef = useRef<HTMLDivElement>(null);

    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);

    const springConfig = { damping: 25, stiffness: 150 };
    const cursorX = useSpring(mouseX, springConfig);
    const cursorY = useSpring(mouseY, springConfig);

    const handleMouseMove = useCallback(
        (e: React.MouseEvent) => {
            if (!hasFinePointer || !containerRef.current) return;
            const rect = containerRef.current.getBoundingClientRect();
            mouseX.set(e.clientX - rect.left);
            mouseY.set(e.clientY - rect.top);
        },
        [hasFinePointer, mouseX, mouseY]
    );

    const handleNext = () => {
        setActiveIndex((prev) => (prev + 1) % testimonials.length);
    };

    const currentTestimonial = testimonials[activeIndex];

    return (
        <div
            ref={containerRef}
            className="relative w-full max-w-xl mx-auto py-14 sm:py-20 px-4 sm:px-8 cursor-pointer md:cursor-none"
            onMouseMove={hasFinePointer ? handleMouseMove : undefined}
            onMouseEnter={hasFinePointer ? () => setIsHovered(true) : undefined}
            onMouseLeave={hasFinePointer ? () => setIsHovered(false) : undefined}
            onClick={handleNext}
        >
            {/* Custom magnetic cursor (desktop fine pointer only) */}
            {hasFinePointer && (
                <motion.div
                    className="pointer-events-none absolute z-50"
                    style={{
                        x: cursorX,
                        y: cursorY,
                        translateX: "-50%",
                        translateY: "-50%",
                    }}
                >
                    <motion.div
                        className="rounded-full bg-primary shadow-xl shadow-primary/20 border border-primary/20 flex items-center justify-center"
                        animate={{
                            width: isHovered ? 80 : 0,
                            height: isHovered ? 80 : 0,
                            opacity: isHovered ? 1 : 0,
                        }}
                        transition={{ type: "spring", damping: 20, stiffness: 200 }}
                    >
                        <motion.span
                            className="text-white text-xs font-medium tracking-wider uppercase"
                            animate={{ opacity: isHovered ? 1 : 0 }}
                            transition={{ delay: 0.08 }}
                        >
                            Next
                        </motion.span>
                    </motion.div>
                </motion.div>
            )}

            {/* Floating index indicator */}
            <div className="absolute top-5 right-4 sm:top-8 sm:right-8 flex items-baseline gap-1 font-mono text-xs">
                <motion.span
                    className="text-xl sm:text-2xl font-light text-foreground"
                    key={activeIndex}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                >
                    {String(activeIndex + 1).padStart(2, "0")}
                </motion.span>
                <span className="text-muted-foreground">/</span>
                <span className="text-muted-foreground">
                    {String(testimonials.length).padStart(2, "0")}
                </span>
            </div>

            {/* Stacked avatar previews for other testimonials */}
            <div className="absolute top-6 left-4 sm:top-8 sm:left-8 flex -space-x-2 opacity-70">
                {testimonials.map((t, i) => (
                    <div
                        key={i}
                        className={`relative w-6 h-6 rounded-full border-2 border-background overflow-hidden transition-opacity duration-300 ${
                            i === activeIndex
                                ? "ring-1 ring-accent ring-offset-1 ring-offset-background opacity-100"
                                : "grayscale opacity-50"
                        }`}
                    >
                        <Image
                            src={t.avatar}
                            alt={t.author}
                            width={24}
                            height={24}
                            sizes="24px"
                            loading="lazy"
                            className="w-full h-full object-cover"
                        />
                    </div>
                ))}
            </div>

            {/* Main content */}
            <div className="relative mt-8 md:mt-0">
                <AnimatePresence mode="wait">
                    <motion.blockquote
                        key={activeIndex}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.18 } }}
                        className="text-xl md:text-2xl font-light leading-relaxed tracking-tight text-foreground"
                    >
                        <SplitText text={currentTestimonial.quote} />
                    </motion.blockquote>
                </AnimatePresence>

                {/* Author with reveal line */}
                <div className="mt-12 relative">
                    <div className="flex items-center gap-4">
                        <div className="relative w-12 h-12 shrink-0">
                            <div className="absolute -inset-1.5 rounded-full border border-accent/40" />
                            {testimonials.map((t, i) => (
                                <Image
                                    key={t.avatar}
                                    src={t.avatar}
                                    alt={t.author}
                                    width={48}
                                    height={48}
                                    sizes="48px"
                                    loading="lazy"
                                    className={`absolute inset-0 w-12 h-12 rounded-full object-cover grayscale transition-opacity duration-300 ${
                                        i === activeIndex ? "opacity-100 z-[1]" : "opacity-0 z-0"
                                    }`}
                                />
                            ))}
                        </div>

                        <AnimatePresence mode="wait">
                            <motion.div
                                key={activeIndex}
                                className="relative pl-4"
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                transition={{ duration: 0.25 }}
                            >
                                <motion.div
                                    className="absolute left-0 top-0 bottom-0 w-px bg-accent"
                                    initial={{ scaleY: 0 }}
                                    animate={{ scaleY: 1 }}
                                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                                    style={{ originY: 0 }}
                                />
                                <span className="block text-sm font-medium text-foreground tracking-wide">
                                    {currentTestimonial.author}
                                </span>
                                <span className="block text-xs text-muted-foreground mt-0.5 font-mono uppercase tracking-widest">
                                    {currentTestimonial.role} — {currentTestimonial.company}
                                </span>
                            </motion.div>
                        </AnimatePresence>
                    </div>
                </div>

                {/* Progress bar */}
                <div className="mt-16 h-px bg-border relative overflow-hidden">
                    <motion.div
                        className="absolute inset-y-0 left-0 bg-accent"
                        initial={{ width: "0%" }}
                        animate={{
                            width: `${((activeIndex + 1) / testimonials.length) * 100}%`,
                        }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    />
                </div>
            </div>

            {/* Hint */}
            <div className="absolute bottom-4 left-8 flex items-center gap-2 opacity-30">
                <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono hidden md:inline-block">
                    Click anywhere to next
                </span>
                <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono md:hidden">
                    Tap to next
                </span>
            </div>
        </div>
    );
}
