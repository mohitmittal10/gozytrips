"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Zap,
  Plane,
  FileText,
  FileSpreadsheet,
  ShieldCheck,
} from "@/components/icons";

const BARCODE_INDICES = Array.from({ length: 26 }, (_, i) => i);

/**
 * Animates via direct DOM textContent updates strictly when the target changes
 * after mount — zero rAF work on initial load and zero React re-renders per frame.
 */
function AnimatedStatNumber({ value }: { value: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const currentRef = useRef(value);
  const mountedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (!mountedRef.current) {
      mountedRef.current = true;
      currentRef.current = value;
      el.textContent = value.toLocaleString();
      return;
    }

    const from = currentRef.current;
    if (from === value) return;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      currentRef.current = value;
      el.textContent = value.toLocaleString();
      return;
    }

    let rafId = 0;
    const duration = 320;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (value - from) * eased);
      currentRef.current = next;
      if (ref.current) {
        ref.current.textContent = next.toLocaleString();
      }
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <div
      ref={ref}
      className="font-mono text-3xl sm:text-4xl font-bold text-slate-700 dark:text-[#71717A] mb-1.5 tabular-nums"
    >
      {value.toLocaleString()}
    </div>
  );
}

function Barcode({ seed = 10 }: { seed: number }) {
  const bars = useMemo(
    () =>
      BARCODE_INDICES.map((i) =>
        (i + seed) % 4 === 0 ? 34 : (i + seed) % 3 === 0 ? 24 : 14
      ),
    [seed]
  );

  return (
    <div className="flex items-end gap-[2px] h-[34px]" aria-hidden="true">
      {bars.map((h, i) => (
        <div
          key={i}
          className="transition-[height] duration-200"
          style={{
            width: i % 3 === 0 ? 2.5 : 1.5,
            height: h,
            background: "currentColor",
            opacity: 0.7,
          }}
        />
      ))}
    </div>
  );
}

export function BoardingPassCalculatorSection({
  oldHours = 5,
  newHours = 0.25,
  defaultMonthly = 10,
}: {
  oldHours?: number;
  newHours?: number;
  defaultMonthly?: number;
}) {
  const [monthly, setMonthly] = useState(defaultMonthly);

  const manualHoursMonth = monthly * oldHours;
  const wanderlabsHoursMonth = Math.round(monthly * newHours * 10) / 10;
  const hoursSavedMonth = manualHoursMonth - wanderlabsHoursMonth;
  const yearlyHoursSaved = Math.round(hoursSavedMonth * 12);
  const workdaysSavedYear = Math.round((hoursSavedMonth * 12) / 8);
  const extraVacationMonths =
    Math.round(((hoursSavedMonth * 12) / 8 / 20) * 10) / 10;

  return (
    <>
      <div className="bp-card flex flex-col md:flex-row rounded-[24px] shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
        {/* ── Main Pass ── */}
        <div className="bp-main-stub flex-1 bg-gradient-to-br from-white via-slate-50 to-amber-50/40 dark:from-[#141b2d] dark:to-[#0a0e18] border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/10 text-slate-900 dark:text-[#F0EFE9] p-5 sm:p-8 md:p-[36px_40px] font-body rounded-t-[24px] md:rounded-l-[24px] md:rounded-tr-none relative overflow-hidden">
          <div
            className="absolute top-0 left-0 right-0 h-[2px]"
            style={{
              background:
                "linear-gradient(90deg, #E8A33D 0%, rgba(232,163,61,0.2) 100%)",
            }}
          />

          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-orange-500/10">
                <Plane size={16} className="text-amber-500 dark:text-amber-400" />
              </div>
              <div>
                <span className="font-mono text-[11px] tracking-[0.14em] uppercase text-[#E8A33D] font-bold">
                  Time Reclaimed Pass
                </span>
                <p className="text-xs text-slate-500 dark:text-[#8B95B0] m-0">
                  Interactive Savings Calculator
                </p>
              </div>
            </div>

            <div className="hidden sm:inline-flex px-3 py-1 rounded-full border border-emerald-500/30 dark:border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              Save ~95% of quote time
            </div>
          </div>

          <div className="p-4 sm:p-6 rounded-2xl bg-white/90 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] mb-6 sm:mb-8 shadow-sm dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <label
                  htmlFor="bp-monthly-itineraries"
                  className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#F0EFE9] block"
                >
                  Quotes created per month
                </label>
                <span className="text-xs text-slate-500 dark:text-[#8B95B0]">
                  Adjust to match your monthly client enquiries
                </span>
              </div>
              <div className="flex items-baseline gap-1 bg-amber-500/10 border border-amber-500/30 px-3 sm:px-4 py-1.5 rounded-xl shrink-0">
                <span className="font-mono text-[22px] font-bold text-[#E8A33D] tabular-nums">
                  {monthly}
                </span>
                <span className="text-xs text-[#E8A33D] font-semibold">trips</span>
              </div>
            </div>

            <input
              id="bp-monthly-itineraries"
              type="range"
              min={1}
              max={40}
              step={1}
              value={monthly}
              onChange={(e) => setMonthly(Number(e.target.value))}
              className="bp-slider"
            />

            <div className="flex justify-between gap-2 mt-2">
              <span className="font-mono text-[10px] sm:text-[11px] text-slate-600 dark:text-[#5E6680]">
                1 quote/mo
              </span>
              <span className="font-mono text-[10px] sm:text-[11px] text-slate-600 dark:text-[#5E6680]">
                20 quotes/mo
              </span>
              <span className="font-mono text-[10px] sm:text-[11px] text-slate-600 dark:text-[#5E6680]">
                40 quotes/mo
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-6 rounded-2xl bg-white/90 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.06] mb-6 sm:mb-8 shadow-sm dark:shadow-none">
            <h4 className="text-xs uppercase tracking-wider text-slate-500 dark:text-[#8B95B0] font-bold mb-4">
              Monthly Time Spent Comparison
            </h4>

            <div className="mb-4">
              <div className="flex flex-wrap justify-between gap-1 text-xs mb-1.5 font-medium">
                <span className="text-slate-600 dark:text-zinc-400 flex items-center gap-2">
                  <Clock className="size-3.5 text-slate-600 dark:text-[#71717A] shrink-0" />
                  Manual / Word / Excel ({oldHours}h per quote)
                </span>
                <span className="font-mono text-slate-800 dark:text-zinc-300 font-bold shrink-0 tabular-nums">
                  {manualHoursMonth} hrs/mo
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-white/5 h-3.5 rounded-full overflow-hidden p-0.5 border border-slate-300 dark:border-white/5">
                <div className="bg-slate-500 dark:bg-zinc-600 h-full rounded-full w-full" />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap justify-between gap-1 text-xs mb-1.5 font-medium">
                <span className="text-slate-600 dark:text-zinc-400 flex items-center gap-2">
                  <Zap className="size-3.5 text-amber-500 dark:text-[#71717A] shrink-0" />
                  With WanderLabs (15 mins per quote)
                </span>
                <span className="font-mono text-slate-800 dark:text-zinc-300 font-bold shrink-0 tabular-nums">
                  {wanderlabsHoursMonth} hrs/mo
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-white/5 h-3.5 rounded-full overflow-hidden p-0.5 border border-slate-300 dark:border-white/5">
                <div
                  className="bg-amber-500 dark:bg-zinc-400 h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${Math.max(4, (wanderlabsHoursMonth / manualHoursMonth) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-5">
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-md dark:shadow-none">
              <AnimatedStatNumber value={yearlyHoursSaved} />
              <div className="text-xs font-semibold text-slate-900 dark:text-[#F0EFE9]">
                Hours Saved / Year
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#8B95B0] mt-0.5">
                Time redirectable to closing deals
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-md dark:shadow-none">
              <AnimatedStatNumber value={workdaysSavedYear} />
              <div className="text-xs font-semibold text-slate-900 dark:text-[#F0EFE9]">
                Full Workdays Saved
              </div>
              <div className="text-[11px] text-slate-500 dark:text-[#8B95B0] mt-0.5">
                Equivalent to ~{extraVacationMonths} extra vacation months
              </div>
            </div>
          </div>
        </div>

        {/* ── Side Stub (Ticket Details) ── */}
        <div className="bp-side-stub w-full md:w-[260px] bg-slate-100 dark:bg-gradient-to-b dark:from-[#0f1423] dark:to-[#080c14] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-[#F0EFE9] p-5 sm:p-7 md:p-[36px_30px] flex flex-col justify-between gap-5 font-body rounded-b-[24px] md:rounded-r-[24px] md:rounded-bl-none shrink-0 relative overflow-hidden">
          <div>
            <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#E8A33D] mb-4 font-bold">
              Flight Summary
            </div>

            <div className="flex flex-col gap-3.5">
              <div>
                <span className="text-[11px] text-slate-500 dark:text-[#6C7693] uppercase tracking-wider block">
                  Origin
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-[#F0EFE9] flex items-center gap-1.5 mt-0.5">
                  <FileSpreadsheet className="size-3.5 text-slate-600 dark:text-zinc-400 shrink-0" />
                  Manual Docs &amp; PDFs
                </span>
              </div>
              <div className="h-px bg-slate-200 dark:bg-white/5 w-full" />
              <div>
                <span className="text-[11px] text-slate-500 dark:text-[#6C7693] uppercase tracking-wider block">
                  Destination
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-[#F0EFE9] flex items-center gap-1.5 mt-0.5">
                  <FileText className="size-3.5 text-amber-500 dark:text-zinc-400 shrink-0" />
                  Smart Proposals
                </span>
              </div>
              <div className="h-px bg-slate-200 dark:bg-white/5 w-full" />
              <div>
                <span className="text-[11px] text-slate-500 dark:text-[#6C7693] uppercase tracking-wider block">
                  Status
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200 dark:bg-zinc-800 text-slate-800 dark:text-zinc-300 mt-1">
                  <ShieldCheck className="size-3 text-slate-600 dark:text-zinc-400" />
                  100% Automated
                </span>
              </div>
            </div>
          </div>

          <div>
            <Barcode seed={monthly} />
            <div className="font-mono text-[10px] tracking-widest text-slate-500 dark:text-[#6C7693] mt-2.5 text-center tabular-nums">
              WL-SAVINGS-{String(monthly).padStart(2, "0")}X
            </div>
          </div>
        </div>
      </div>

      <p className="font-body text-xs text-[#6C7693] mt-4 text-center">
        Calculation baseline: ~{oldHours} hours per manual quote vs. ~15 mins on
        WanderLabs. Adjust the slider to see your exact personal return on
        investment.
      </p>
    </>
  );
}
