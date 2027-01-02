"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RefreshCw,
  Check,
  Star,
  ChevronRight,
} from "@/components/icons";
import { cn } from "@/lib/utils";

/* ── 1. Quote Speed — animated itinerary timeline ── */
const itineraryDays = [
  { day: "Day 1", label: "Delhi → Agra" },
  { day: "Day 2", label: "Taj Mahal + Agra Fort" },
  { day: "Day 3", label: "Agra → Jaipur" },
  { day: "Day 4", label: "City Palace & Amer" },
];

function QuoteSpeedDemo() {
  const [revealed, setRevealed] = useState(0);
  const doneRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !doneRef.current) {
          doneRef.current = true;
          observer.disconnect();
          let count = 0;
          intervalId = setInterval(() => {
            count++;
            setRevealed(count);
            if (count >= itineraryDays.length && intervalId) {
              clearInterval(intervalId);
              intervalId = null;
            }
          }, 500);
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (intervalId) clearInterval(intervalId);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col justify-end p-6 gap-2">
      <AnimatePresence>
        {itineraryDays.slice(0, revealed).map((d) => (
          <motion.div
            key={d.day}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-center gap-3 bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.07] rounded-xl px-3 py-2"
          >
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-zinc-500">
                {d.day}
              </p>
              <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
                {d.label}
              </p>
            </div>
            <Check className="size-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          </motion.div>
        ))}
      </AnimatePresence>
      {revealed === 0 && (
        <p className="text-slate-500 dark:text-zinc-600 text-xs text-center py-4">
          Building itinerary…
        </p>
      )}
    </div>
  );
}

/* ── 2. Markup Math ── */
function MarkupDemo() {
  const [markup, setMarkup] = useState(15);
  const base = 42000;
  const adult = Math.round((base * (1 + markup / 100)) / 100) * 100;
  const child = Math.round((adult * 0.7) / 100) * 100;
  const infant = Math.round((adult * 0.15) / 100) * 100;

  return (
    <div className="relative w-full h-full flex flex-col justify-end p-5 gap-3">
      <div
        aria-hidden="true"
        className="absolute -top-12 right-0 w-44 h-44 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(16, 185, 129, 0.12) 0%, rgba(16, 185, 129, 0) 70%)",
        }}
      />
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-zinc-500">
          Your markup
        </span>
        <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm tabular-nums">
          {markup}%
        </span>
      </div>
      <input
        type="range"
        min={5}
        max={40}
        value={markup}
        aria-label="Markup percentage"
        onChange={(e) => setMarkup(Number(e.target.value))}
        className="w-full accent-emerald-500 h-1 rounded-full"
      />
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mt-1">
        {[
          { label: "Adult", value: adult },
          { label: "Child", value: child },
          { label: "Infant", value: infant },
        ].map((r) => (
          <div
            key={r.label}
            className="rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.07] p-1.5 sm:p-2.5 text-center min-w-0"
          >
            <p className="text-[9px] uppercase tracking-wider sm:tracking-widest text-slate-500 dark:text-zinc-500 mb-1 truncate">
              {r.label}
            </p>
            <p className="text-[11px] sm:text-xs font-black text-slate-900 dark:text-white truncate tabular-nums">
              ₹{r.value.toLocaleString("en-IN")}
            </p>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-slate-500 dark:text-zinc-600 text-center mt-1">
        Base ₹{base.toLocaleString("en-IN")} · auto-split instant
      </p>
    </div>
  );
}

/* ── 3. Live Edit ── */
const editDays = [
  { id: 1, label: "Udaipur city tour", hotel: "Taj Lake Palace" },
  { id: 2, label: "Boat ride + markets", hotel: "Leela Palace" },
  { id: 3, label: "Fly to Jodhpur", hotel: "RAAS Jodhpur" },
];

function LiveEditDemo() {
  const [items, setItems] = useState(editDays);
  const [swapping, setSwapping] = useState(false);
  const doneRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !doneRef.current) {
          doneRef.current = true;
          observer.disconnect();
          t1 = setTimeout(() => {
            setSwapping(true);
            t2 = setTimeout(() => {
              setItems((prev) => {
                const next = [...prev];
                [next[0], next[1]] = [next[1], next[0]];
                return next;
              });
              setSwapping(false);
            }, 450);
          }, 1100);
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, []);

  return (
    <div ref={containerRef} className="relative w-full h-full flex flex-col justify-end p-5 gap-2">
      <div className="absolute top-4 right-5 flex items-center gap-1.5 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-3 py-1">
        <RefreshCw className="size-3 text-indigo-500 dark:text-indigo-400" />
        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 tracking-wide">
          2-click swap
        </span>
      </div>
      {items.map((item, i) => (
        <motion.div
          key={item.id}
          layout
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3 py-2 border transition-colors duration-300",
            swapping && i < 2
              ? "border-indigo-500/30 bg-indigo-500/[0.06]"
              : "border-slate-200 dark:border-white/[0.07] bg-slate-100 dark:bg-white/[0.03]"
          )}
        >
          <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-white/[0.05] text-[11px] font-black text-slate-700 dark:text-zinc-500">
            {i + 1}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
              {item.label}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-zinc-500 truncate">
              {item.hotel}
            </p>
          </div>
          <ChevronRight className="size-3 text-slate-600 dark:text-zinc-700" />
        </motion.div>
      ))}
    </div>
  );
}

/* ── 4. Proposal Quality lightweight inline SVG chart (zero Recharts!) ── */
const proposalChartData = [
  { month: "Jan", wanderlabs: 92, manual: 38 },
  { month: "Feb", wanderlabs: 94, manual: 42 },
  { month: "Mar", wanderlabs: 96, manual: 35 },
  { month: "Apr", wanderlabs: 95, manual: 40 },
  { month: "May", wanderlabs: 98, manual: 36 },
  { month: "Jun", wanderlabs: 97, manual: 44 },
];

const CHART_W = 360;
const CHART_H = 112;
const PAD_TOP = 8;
const PAD_BOTTOM = 4;

function buildPathPoints(values: number[]) {
  const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
  const stepX = CHART_W / (values.length - 1);
  return values.map((v, i) => ({
    x: i * stepX,
    y: PAD_TOP + usableH - (v / 100) * usableH,
  }));
}

function buildSmoothLine(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

const WL_POINTS = buildPathPoints(proposalChartData.map((d) => d.wanderlabs));
const MANUAL_POINTS = buildPathPoints(proposalChartData.map((d) => d.manual));
const WL_LINE = buildSmoothLine(WL_POINTS);
const WL_AREA = `${WL_LINE} L ${CHART_W} ${CHART_H} L 0 ${CHART_H} Z`;
const MANUAL_LINE = buildSmoothLine(MANUAL_POINTS);
const MANUAL_AREA = `${MANUAL_LINE} L ${CHART_W} ${CHART_H} L 0 ${CHART_H} Z`;

function ProposalQualityDemo() {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const activePoint = hoverIdx !== null ? proposalChartData[hoverIdx] : null;

  return (
    <div className="w-full h-full flex flex-col justify-end p-5 gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-zinc-500">
            Client trust score
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-white">
            4.9 <span className="text-sm font-normal text-slate-500 dark:text-zinc-500">/ 5.0</span>
          </p>
        </div>
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className="size-4 fill-violet-500 dark:fill-violet-400 text-violet-500 dark:text-violet-400"
            />
          ))}
        </div>
      </div>

      <div
        className="relative h-28 w-full"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Client trust score comparison between WanderLabs and manual quotes"
        >
          <defs>
            <linearGradient id="fillWL-svg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.45" />
              <stop offset="75%" stopColor="#a855f7" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="fillM-svg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#64748b" stopOpacity="0.35" />
              <stop offset="75%" stopColor="#64748b" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((ratio) => (
            <line
              key={ratio}
              x1="0"
              x2={CHART_W}
              y1={CHART_H * ratio}
              y2={CHART_H * ratio}
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="1"
            />
          ))}

          <path d={MANUAL_AREA} fill="url(#fillM-svg)" />
          <path d={MANUAL_LINE} fill="none" stroke="#64748b" strokeWidth="1.75" />

          <path d={WL_AREA} fill="url(#fillWL-svg)" />
          <path d={WL_LINE} fill="none" stroke="#a855f7" strokeWidth="2.25" />

          {proposalChartData.map((d, i) => {
            const segW = CHART_W / proposalChartData.length;
            return (
              <rect
                key={d.month}
                x={i * segW}
                y={0}
                width={segW}
                height={CHART_H}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}

          {hoverIdx !== null && (
            <>
              <circle
                cx={WL_POINTS[hoverIdx].x}
                cy={WL_POINTS[hoverIdx].y}
                r="4"
                fill="#a855f7"
              />
              <circle
                cx={MANUAL_POINTS[hoverIdx].x}
                cy={MANUAL_POINTS[hoverIdx].y}
                r="3.5"
                fill="#64748b"
              />
            </>
          )}
        </svg>

        {activePoint && hoverIdx !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-[10px] shadow-md"
            style={{
              left: `${Math.min(72, Math.max(4, (hoverIdx / (proposalChartData.length - 1)) * 75))}%`,
            }}
          >
            <p className="font-bold text-slate-900 dark:text-white mb-0.5">
              {activePoint.month}
            </p>
            <p className="text-violet-600 dark:text-violet-400">
              WanderLabs: {activePoint.wanderlabs}
            </p>
            <p className="text-slate-500 dark:text-zinc-400">
              Manual: {activePoint.manual}
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-zinc-500">
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-violet-500 dark:bg-violet-400 inline-block" />
          WanderLabs
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-slate-400 dark:bg-zinc-500 inline-block" />
          Manual
        </span>
      </div>
    </div>
  );
}

export function ProblemsBento() {
  const cards = [
    {
      tag: "Quote Speed Problem",
      headline: "Be first to reply, every single time.",
      detail:
        "Clients book whoever replies first. While others type Day 1 in Word, you've already sent a complete trip — hotels, timings, costs, everything.",
      accent: "orange",
      demo: <QuoteSpeedDemo />,
      colSpan: "md:col-span-3",
      rowHeight: "min-h-[22rem]",
      demoHeight: "h-48",
    },
    {
      tag: "Markup Math Headache",
      headline: "Never lose money from a wrong calculation again.",
      detail:
        "Set a margin once. WanderLabs auto-splits the exact price for adults, kids, and infants — taxes included — in under a second.",
      accent: "emerald",
      demo: <MarkupDemo />,
      colSpan: "md:col-span-3",
      rowHeight: "min-h-[22rem]",
      demoHeight: "h-56",
    },
    {
      tag: "10 Client Changes Problem",
      headline: "Edit the itinerary live without starting over.",
      detail:
        "Client wants an extra day in Udaipur? Swap it in 2 clicks. Pricing and schedule update instantly.",
      accent: "indigo",
      demo: <LiveEditDemo />,
      colSpan: "md:col-span-3",
      rowHeight: "min-h-[22rem]",
      demoHeight: "h-44",
    },
    {
      tag: "Amateur Look Problem",
      headline: "Look like a 50-person agency, even solo.",
      detail:
        "Send clean, magazine-style proposals. When your quote looks premium, clients stop bargaining and start asking when to pay.",
      accent: "violet",
      demo: <ProposalQualityDemo />,
      colSpan: "md:col-span-3",
      rowHeight: "min-h-[22rem]",
      demoHeight: "h-52",
    },
  ];

  const accentBorder: Record<string, string> = {
    orange: "hover:border-orange-500/30",
    emerald: "hover:border-emerald-500/30",
    indigo: "hover:border-indigo-500/30",
    violet: "hover:border-violet-500/30",
  };

  return (
    <section className="py-24 px-4 md:px-8 relative">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.45 }}
          className="text-center mb-14"
        >
          <p className="text-[11px] font-black uppercase tracking-[0.3em] text-slate-500 dark:text-zinc-500 mb-3">
            4 Problems WanderLabs Kills
          </p>
          <h2 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
            The things every travel agent{" "}
            <span className="text-slate-500 dark:text-[#71717A]">loses sleep over</span>
          </h2>
          <p className="text-slate-600 dark:text-zinc-500 text-sm md:text-base mt-4 max-w-xl mx-auto">
            Not just promises — each card shows exactly how WanderLabs fixes it live.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
          {cards.map((card, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ delay: i * 0.07, duration: 0.45 }}
              className={cn(
                "group relative rounded-3xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-white/[0.03] shadow-xl dark:shadow-none overflow-hidden",
                "transition-transform duration-300 hover:-translate-y-1 flex flex-col",
                card.colSpan,
                card.rowHeight,
                accentBorder[card.accent]
              )}
            >
              <div className="absolute top-0 left-0 right-0 h-px bg-indigo-500/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <div className="absolute inset-0 bg-indigo-500/[0.03] opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

              <div className="relative z-10 p-7 pb-3 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-zinc-500">
                    {card.tag}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  {card.headline}
                </h3>
                <p className="text-slate-600 dark:text-zinc-400 text-sm leading-relaxed font-light">
                  {card.detail}
                </p>
              </div>

              <div className={cn("relative flex-1 overflow-hidden", card.demoHeight)}>
                {card.demo}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
