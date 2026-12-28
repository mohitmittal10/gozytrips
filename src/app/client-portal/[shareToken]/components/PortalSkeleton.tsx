"use client";

import React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PORTAL_UI } from "./portal-utils";
import { cn } from "@/lib/utils";

export function DashboardSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#07090D]">
      {/* Header skeleton */}
      <div className="border-b border-stone-200/80 dark:border-white/[0.07] bg-[#FAF8F5]/85 dark:bg-[#07090D]/85 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="w-9 h-9 rounded-full" />
            <div className="space-y-1.5">
              <Skeleton className="w-28 h-3.5" />
              <Skeleton className="w-36 h-3" />
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <Skeleton className="w-24 h-8 rounded-full" />
            <Skeleton className="w-24 h-8 rounded-full" />
            <Skeleton className="w-20 h-8 rounded-full" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="w-8 h-8 rounded-full" />
            <Skeleton className="w-20 h-8 rounded-full" />
          </div>
        </div>
      </div>

      {/* Main editorial skeleton */}
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        <div className={cn(PORTAL_UI.card, "p-6 sm:p-8 space-y-5")}>
          <Skeleton className="w-32 h-6 rounded-full" />
          <Skeleton className="w-3/4 max-w-lg h-9" />
          <Skeleton className="w-full max-w-md h-4" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="w-36 h-7 rounded-full" />
            <Skeleton className="w-28 h-7 rounded-full" />
            <Skeleton className="w-28 h-7 rounded-full" />
          </div>
          <div className="pt-4 border-t border-stone-200/80 dark:border-white/[0.06] grid grid-cols-4 gap-4">
            <Skeleton className="h-12 rounded-2xl" />
            <Skeleton className="h-12 rounded-2xl" />
            <Skeleton className="h-12 rounded-2xl" />
            <Skeleton className="h-12 rounded-2xl" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={cn(PORTAL_UI.card, "lg:col-span-7 p-6 space-y-4")}>
            <Skeleton className="w-40 h-5" />
            <Skeleton className="h-14 rounded-2xl" />
            <Skeleton className="h-14 rounded-2xl" />
            <Skeleton className="h-14 rounded-2xl" />
          </div>

          <div className={cn(PORTAL_UI.card, "lg:col-span-5 p-6 space-y-4")}>
            <div className="flex items-center gap-3">
              <Skeleton className="w-11 h-11 rounded-full" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="w-32 h-4" />
                <Skeleton className="w-24 h-3" />
              </div>
            </div>
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-10 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ItinerarySkeleton() {
  return (
    <div className="space-y-6">
      <div className={cn(PORTAL_UI.card, "p-6 sm:p-8 space-y-4")}>
        <Skeleton className="w-36 h-3.5" />
        <Skeleton className="w-2/3 h-8" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="w-32 h-7 rounded-full" />
          <Skeleton className="w-28 h-7 rounded-full" />
          <Skeleton className="w-24 h-7 rounded-full" />
        </div>
      </div>

      <div className="flex gap-2">
        <Skeleton className="flex-1 h-10 rounded-full" />
        <Skeleton className="flex-1 h-10 rounded-full" />
        <Skeleton className="flex-1 h-10 rounded-full" />
        <Skeleton className="flex-1 h-10 rounded-full" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="hidden lg:block lg:col-span-3 space-y-2">
          <Skeleton className="h-12 rounded-2xl" />
          <Skeleton className="h-12 rounded-2xl" />
          <Skeleton className="h-12 rounded-2xl" />
        </div>
        <div className="lg:col-span-9 space-y-5">
          <div className={cn(PORTAL_UI.card, "overflow-hidden")}>
            <Skeleton className="h-48 w-full rounded-none" />
            <div className="p-6 space-y-3">
              <Skeleton className="w-3/4 h-4" />
              <Skeleton className="w-1/2 h-4" />
              <Skeleton className="w-5/6 h-4" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
