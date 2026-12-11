import React from "react";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CRM_PAGINATION_CONFIG, CRM_UI } from "../config/crm-ui";

export interface CrmKpiCardProps {
    title: string;
    value: string | number;
    subtext?: string;
    icon?: React.ComponentType<{ className?: string }>;
    iconBg?: string;
    iconColor?: string;
    loading?: boolean;
    badge?: string;
    valueClassName?: string;
    className?: string;
}

/** Compact, unified enterprise KPI card shared across Dashboard and Finance views. */
export function CrmKpiCard({
    title,
    value,
    subtext,
    icon: Icon,
    iconBg = "bg-slate-100 dark:bg-white/5",
    iconColor = "text-primary",
    loading = false,
    badge,
    valueClassName,
    className,
}: CrmKpiCardProps) {
    return (
        <div
            className={cn(
                CRM_UI.surfaceCard,
                "metric-card p-3 sm:p-3.5 relative overflow-hidden group hover:border-primary/40 transition-all duration-200",
                className
            )}
        >
            <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 mb-1 min-w-0">
                        <p className="metric-label text-[10px] text-slate-600 dark:text-zinc-400 font-bold uppercase tracking-wider truncate">
                            {title}
                        </p>
                        {badge && (
                            <Badge
                                variant="outline"
                                className="text-[9px] px-1.5 py-0 border-primary/30 text-primary h-4 shrink-0 font-bold bg-primary/10 leading-none"
                            >
                                {badge}
                            </Badge>
                        )}
                    </div>
                    <p
                        className={cn(
                            "metric-value text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums leading-tight truncate",
                            valueClassName
                        )}
                    >
                        {loading ? (
                            <span className="inline-block w-14 h-5 bg-slate-200 dark:bg-white/10 rounded animate-pulse" />
                        ) : (
                            value
                        )}
                    </p>
                    {subtext && (
                        <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 truncate font-medium leading-snug">
                            {subtext}
                        </p>
                    )}
                </div>
                {Icon && (
                    <div
                        className={cn(
                            "w-7 h-7 rounded-lg flex items-center justify-center shrink-0",
                            iconBg
                        )}
                    >
                        <Icon className={cn("w-3.5 h-3.5", iconColor)} />
                    </div>
                )}
            </div>
        </div>
    );
}

export interface CrmEmptyStateProps {
    icon: React.ReactNode;
    title: string;
    description?: string;
    action?: React.ReactNode;
    compact?: boolean;
    className?: string;
}

/** Compact empty-state surface reused across all CRM tabs and tables. */
export function CrmEmptyState({
    icon,
    title,
    description,
    action,
    compact = false,
    className,
}: CrmEmptyStateProps) {
    return (
        <div
            className={cn(
                CRM_UI.surfaceCard,
                compact ? "py-7 px-4" : "py-10 px-4 sm:px-6",
                "text-center text-slate-700 dark:text-zinc-300 flex flex-col items-center justify-center gap-2",
                className
            )}
        >
            <div className="text-slate-500 dark:text-zinc-400 opacity-70">{icon}</div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
            {description && (
                <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md font-medium leading-relaxed">
                    {description}
                </p>
            )}
            {action && <div className="pt-1.5">{action}</div>}
        </div>
    );
}

export interface CrmPaginationProps {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemLabel?: string;
    onPageChange: (page: number) => void;
    maxVisiblePages?: number;
    className?: string;
}

/** Consistent, overflow-safe enterprise pagination bar for lists and tables. */
export function CrmPagination({
    currentPage,
    totalPages,
    totalItems,
    itemLabel = "total",
    onPageChange,
    maxVisiblePages = CRM_PAGINATION_CONFIG.maxVisiblePages,
    className,
}: CrmPaginationProps) {
    if (totalPages <= 1) return null;

    const half = Math.floor(maxVisiblePages / 2);
    const windowCount = Math.min(totalPages, maxVisiblePages);
    const pages = Array.from({ length: windowCount }, (_, i) => {
        if (totalPages <= maxVisiblePages) return i + 1;
        if (currentPage <= half + 1) return i + 1;
        if (currentPage >= totalPages - half) return totalPages - maxVisiblePages + 1 + i;
        return currentPage - half + i;
    });

    return (
        <div
            className={cn(
                "flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-200/80 dark:border-white/10",
                className
            )}
        >
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium tabular-nums">
                Page <span className="text-slate-900 dark:text-white font-semibold">{currentPage}</span> of{" "}
                <span className="text-slate-900 dark:text-white font-semibold">{totalPages}</span> ({totalItems}{" "}
                {itemLabel})
            </p>
            <div className="flex items-center gap-1">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Previous page"
                    title="Previous page"
                    className="h-7 w-7 rounded-lg text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    disabled={currentPage <= 1}
                    onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                >
                    <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                {pages.map((page) => (
                    <Button
                        key={page}
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-current={page === currentPage ? "page" : undefined}
                        className={cn(
                            "h-7 min-w-[28px] px-1.5 rounded-lg text-[11px] tabular-nums cursor-pointer",
                            page === currentPage
                                ? "bg-primary/15 text-primary font-bold"
                                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                        )}
                        onClick={() => onPageChange(page)}
                    >
                        {page}
                    </Button>
                ))}
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Next page"
                    title="Next page"
                    className="h-7 w-7 rounded-lg text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                    disabled={currentPage >= totalPages}
                    onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                >
                    <ChevronRight className="w-3.5 h-3.5" />
                </Button>
            </div>
        </div>
    );
}
