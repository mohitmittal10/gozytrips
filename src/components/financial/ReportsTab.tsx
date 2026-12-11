"use client";

import React, { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    TrendingUp,
    DollarSign,
    Download,
    BarChart3,
    CreditCard,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { ScrollDockToolbar } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import { CRM_UI } from "@/app/(site)/crm/config/crm-ui";
import { CrmKpiCard } from "@/app/(site)/crm/components/CrmPrimitives";
import type { TripFinancial } from "@/types/financial";
import type { Currency } from "@/types/pricing";

interface ReportsTabProps {
    financials: TripFinancial[];
    stats: {
        totalRevenue: number;
        totalExpenses: number;
        totalPaid: number;
        totalPending: number;
        totalCommission: number;
        profitMargin: number;
        netProfit: number;
    };
    monthlyData: {
        month: string;
        revenue: number;
        expenses: number;
        payments: number;
    }[];
    cs: (currency?: Currency) => string;
    fm: (amount: number | string, currency?: Currency) => string;
}

export function ReportsTab({ financials, stats, monthlyData, fm }: ReportsTabProps) {
    const [searchQuery, setSearchQuery] = useState("");

    const filteredFinancials = useMemo(() => {
        return financials.filter(
            (fin) =>
                fin.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.tripTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.destination.toLowerCase().includes(searchQuery.toLowerCase())
        );
    }, [financials, searchQuery]);

    const handleExportCSV = () => {
        const headers = [
            "Client",
            "Trip",
            "Destination",
            "Status",
            "Client Price",
            "Expenses",
            "Net Profit",
            "Margin %",
            "Payments Collected",
            "Balance Due",
        ];
        const rows = financials.map((f) => {
            const totalExp = f.expenses.reduce((s, e) => s + e.amount, 0);
            const totalPaid = f.payments.reduce((s, p) => s + p.amount, 0);
            const profit = f.clientPrice - totalExp;
            const margin = f.clientPrice > 0 ? ((profit / f.clientPrice) * 100).toFixed(1) : "0";
            return [
                `"${f.clientName}"`,
                `"${f.tripTitle}"`,
                `"${f.destination}"`,
                `"${f.status}"`,
                f.clientPrice,
                totalExp,
                profit,
                margin,
                totalPaid,
                Math.max(0, f.clientPrice - totalPaid),
            ];
        });

        const csvContent =
            "data:text/csv;charset=utf-8," +
            [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `financial_report_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const realizationPct =
        stats.totalRevenue > 0 ? ((stats.totalPaid / stats.totalRevenue) * 100).toFixed(0) : "0";

    const reportKpis = [
        {
            title: "Total Revenue",
            value: fm(stats.totalRevenue),
            subtext: `${financials.length} total booked trips`,
            icon: DollarSign,
        },
        {
            title: "Net Profit",
            value: fm(stats.netProfit),
            subtext: `${stats.profitMargin.toFixed(1)}% average net margin`,
            icon: TrendingUp,
        },
        {
            title: "Collected Cash",
            value: fm(stats.totalPaid),
            subtext: `${realizationPct}% realization`,
            icon: BarChart3,
        },
        {
            title: "Outstanding Receivable",
            value: fm(stats.totalPending),
            subtext: "Pending client payments",
            icon: CreditCard,
        },
    ];

    return (
        <div className="space-y-3.5">
            {/* Header & Export */}
            <div className={cn(CRM_UI.surfaceCard, "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 p-2.5 sm:px-3.5")}>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white min-w-0">
                    <BarChart3 className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate">Financial Analytics &amp; Profitability</span>
                </div>
                <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-[11px] border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 gap-1.5 cursor-pointer rounded-lg font-semibold shrink-0"
                    onClick={handleExportCSV}
                >
                    <Download className="w-3 h-3" />
                    <span>Export CSV Report</span>
                </Button>
            </div>

            {/* KPI Summary Grid */}
            <div className="crm-metrics-grid">
                {reportKpis.map((kpi) => (
                    <CrmKpiCard
                        key={kpi.title}
                        title={kpi.title}
                        value={kpi.value}
                        subtext={kpi.subtext}
                        icon={kpi.icon}
                        iconBg="bg-slate-100 dark:bg-white/5"
                        iconColor="text-slate-900 dark:text-white"
                    />
                ))}
            </div>

            {/* Monthly Bar Chart */}
            <div className={cn(CRM_UI.surfaceCard, "p-3.5 space-y-3")}>
                <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        Monthly Revenue &amp; Expense Trends (Last 6 Months)
                    </h4>
                </div>

                <div className="grid grid-cols-6 gap-1.5 sm:gap-2 items-end h-[145px] pt-2">
                    {monthlyData.map((m) => {
                        const maxVal = Math.max(
                            ...monthlyData.map((d) => Math.max(d.revenue, d.expenses, d.payments)),
                            1
                        );
                        return (
                            <div
                                key={m.month}
                                className="flex flex-col items-center gap-1 h-full justify-end min-w-0"
                            >
                                <div className="w-full flex gap-0.5 sm:gap-1 h-full items-end justify-center px-0.5">
                                    <div
                                        className="w-2 sm:w-3.5 bg-gradient-to-t from-blue-600 to-blue-400 rounded-t shadow-2xs transition-all hover:brightness-125"
                                        style={{
                                            height: `${(m.revenue / maxVal) * 100}%`,
                                            minHeight: m.revenue > 0 ? "4px" : "0",
                                        }}
                                        title={`Revenue: ${fm(m.revenue)}`}
                                    />
                                    <div
                                        className="w-2 sm:w-3.5 bg-gradient-to-t from-rose-600 to-red-500 rounded-t shadow-2xs transition-all hover:brightness-125"
                                        style={{
                                            height: `${(m.expenses / maxVal) * 100}%`,
                                            minHeight: m.expenses > 0 ? "4px" : "0",
                                        }}
                                        title={`Expenses: ${fm(m.expenses)}`}
                                    />
                                    <div
                                        className="w-2 sm:w-3.5 bg-gradient-to-t from-emerald-600 to-green-400 rounded-t shadow-2xs transition-all hover:brightness-125"
                                        style={{
                                            height: `${(m.payments / maxVal) * 100}%`,
                                            minHeight: m.payments > 0 ? "4px" : "0",
                                        }}
                                        title={`Payments: ${fm(m.payments)}`}
                                    />
                                </div>
                                <span className="text-[10px] text-slate-600 dark:text-gray-400 font-semibold truncate">
                                    {m.month}
                                </span>
                            </div>
                        );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2 justify-center border-t border-slate-200 dark:border-white/5 pt-2.5">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-gray-400 font-medium">
                        <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" /> Revenue
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-gray-400 font-medium">
                        <span className="w-2 h-2 rounded-xs bg-red-500 inline-block" /> Vendor Expenses
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-gray-400 font-medium">
                        <span className="w-2 h-2 rounded-xs bg-emerald-600 dark:bg-emerald-500 inline-block" /> Collected Cash
                    </span>
                </div>
            </div>

            {/* Per-Trip Profitability Table */}
            <div className={cn(CRM_UI.tableCard, "p-3.5 space-y-2.5")}>
                <ScrollDockToolbar dockId="crm-finance-reports-toolbar">
                    {({ mode, inputRef, tabFocusable }) => {
                        const tabIndex = tabFocusable ? undefined : -1;
                        const isCompact = mode === "docked";

                        return (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                    Trip-by-Trip Profitability
                                </h4>
                                <div className={cn("group relative w-full", isCompact ? "sm:w-64" : "sm:w-56")}>
                                    <StitchIcon
                                        name="search"
                                        size={14}
                                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                    />
                                    <Input
                                        ref={inputRef}
                                        tabIndex={tabIndex}
                                        placeholder="Filter trips..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="pl-8 pr-7 bg-slate-100/80 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/20 h-8 text-xs rounded-lg"
                                    />
                                    {searchQuery && (
                                        <button
                                            type="button"
                                            tabIndex={tabIndex}
                                            onClick={() => setSearchQuery("")}
                                            aria-label="Clear search"
                                            title="Clear search"
                                            className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <StitchIcon name="close" size={13} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    }}
                </ScrollDockToolbar>

                <div className="crm-table-wrapper rounded-lg border border-slate-200/80 dark:border-white/[0.06]">
                    <table className="w-full min-w-[540px] text-xs">
                        <thead>
                            <tr className={CRM_UI.tableHeadRow}>
                                <th className={`${CRM_UI.tableHeadCell} text-left`}>Client / Trip</th>
                                <th className={`${CRM_UI.tableHeadCell} text-left`}>Status</th>
                                <th className={`${CRM_UI.tableHeadCell} text-right`}>Gross Revenue</th>
                                <th className={`${CRM_UI.tableHeadCell} text-right`}>Vendor Expenses</th>
                                <th className={`${CRM_UI.tableHeadCell} text-right`}>Net Profit</th>
                                <th className={`${CRM_UI.tableHeadCell} text-right`}>Margin</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                            {filteredFinancials.map((fin) => {
                                const totalExp = fin.expenses.reduce((s, e) => s + e.amount, 0);
                                const profit = fin.clientPrice - totalExp;
                                const margin = fin.clientPrice > 0 ? (profit / fin.clientPrice) * 100 : 0;

                                return (
                                    <tr
                                        key={fin.itineraryId}
                                        className="hover:bg-slate-100/50 dark:hover:bg-white/[0.03] transition-colors"
                                    >
                                        <td className={`${CRM_UI.tableCell} min-w-0`}>
                                            <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
                                                {fin.clientName}
                                            </p>
                                            <p className="text-[11px] text-slate-500 dark:text-gray-500 truncate max-w-[220px]">
                                                {fin.tripTitle} · {fin.destination}
                                            </p>
                                        </td>
                                        <td className={`${CRM_UI.tableCell} whitespace-nowrap`}>
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    CRM_UI.compactBadge,
                                                    "capitalize",
                                                    fin.status === "booked" || fin.status === "confirmed"
                                                        ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                                        : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20"
                                                )}
                                            >
                                                {fin.status}
                                            </Badge>
                                        </td>
                                        <td className={`${CRM_UI.tableCell} text-right font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap`}>
                                            {fm(fin.clientPrice, fin.currency)}
                                        </td>
                                        <td className={`${CRM_UI.tableCell} text-right font-semibold text-red-500 dark:text-red-400 tabular-nums whitespace-nowrap`}>
                                            -{fm(totalExp, fin.currency)}
                                        </td>
                                        <td
                                            className={cn(
                                                `${CRM_UI.tableCell} text-right font-bold tabular-nums whitespace-nowrap`,
                                                profit >= 0
                                                    ? "text-emerald-600 dark:text-emerald-400"
                                                    : "text-red-500 dark:text-red-400"
                                            )}
                                        >
                                            {fm(profit, fin.currency)}
                                        </td>
                                        <td className={`${CRM_UI.tableCell} text-right whitespace-nowrap`}>
                                            <span
                                                className={cn(
                                                    "px-1.5 py-0.5 rounded text-[10px] font-bold inline-block tabular-nums",
                                                    margin >= 25
                                                        ? "bg-green-500/15 text-green-700 dark:text-green-400 border border-green-500/30"
                                                        : margin > 0
                                                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                                                        : "bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30"
                                                )}
                                            >
                                                {margin.toFixed(1)}%
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}

                            {filteredFinancials.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="text-center py-8 text-xs text-slate-500 dark:text-gray-500">
                                        No trips found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
