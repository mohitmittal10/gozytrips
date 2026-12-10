"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { GlassDatePicker } from "@/components/ui/glass-date-picker";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter,
    DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
    Plus, Trash2, CheckCircle2, Clock, Calendar, Sparkles,
    Check, ArrowRight, ShieldCheck, CreditCard
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { FilterToggleButton, ScrollDockToolbar } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import type { TripFinancial, Payment, PaymentMilestone } from "@/types/financial";
import type { Currency } from "@/types/pricing";

interface PaymentsTabProps {
    financials: TripFinancial[];
    paymentMethods: { value: string; label: string }[];
    paymentTypes: { value: string; label: string }[];
    cs: (currency?: Currency) => string;
    fm: (amount: number | string, currency?: Currency) => string;
    selectedTripFin: TripFinancial | null;
    setSelectedTripFin: (fin: TripFinancial | null) => void;
    showAddPayment: boolean;
    setShowAddPayment: (v: boolean) => void;
    addPayment: (itineraryId: string, payment: Omit<Payment, "id">) => Promise<void>;
    deletePayment: (itineraryId: string, paymentId: string) => Promise<void>;
}

export function PaymentsTab({
    financials,
    paymentMethods,
    paymentTypes,
    cs,
    fm,
    selectedTripFin,
    setSelectedTripFin,
    showAddPayment,
    setShowAddPayment,
    addPayment,
    deletePayment,
}: PaymentsTabProps) {
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "paid">("all");

    // Modal state
    const [payAmt, setPayAmt] = useState("");
    const [payMethod, setPayMethod] = useState(paymentMethods[0]?.value ?? "bank_transfer");
    const [payType, setPayType] = useState(paymentTypes[0]?.value ?? "advance");
    const [payRef, setPayRef] = useState("");
    const [payNotes, setPayNotes] = useState("");
    const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);

    // Keep defaults in sync with DB-sourced options
    useEffect(() => {
        if (paymentMethods.length > 0) setPayMethod(paymentMethods[0].value);
    }, [paymentMethods]);
    useEffect(() => {
        if (paymentTypes.length > 0) setPayType(paymentTypes[0].value);
    }, [paymentTypes]);

    const resetForm = () => {
        setPayAmt("");
        setPayMethod(paymentMethods[0]?.value ?? "bank_transfer");
        setPayType(paymentTypes[0]?.value ?? "advance");
        setPayRef("");
        setPayNotes("");
        setPayDate(new Date().toISOString().split("T")[0]);
    };

    /**
     * Smart Open: pre-fills amount, milestone details, and type intelligently
     */
    const handleOpen = (
        fin: TripFinancial,
        opts?: {
            prefillAmount?: number;
            prefillType?: string;
            prefillNotes?: string;
        }
    ) => {
        setSelectedTripFin(fin);
        const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
        const balance = Math.max(0, fin.clientPrice - totalPaid);

        // Autofill amount: custom override, or milestone amount, or remaining balance
        const defaultAmt = opts?.prefillAmount !== undefined
            ? opts.prefillAmount
            : (balance > 0 ? balance : fin.clientPrice);

        // Smart payment type deduction if not explicitly provided
        let defaultType = opts?.prefillType;
        if (!defaultType) {
            if (totalPaid === 0) defaultType = "advance";
            else if (balance <= 0 || defaultAmt >= balance) defaultType = "final";
            else defaultType = "partial";
        }

        setPayAmt(defaultAmt > 0 ? defaultAmt.toString() : "");
        setPayType(defaultType);
        setPayNotes(opts?.prefillNotes || (totalPaid === 0 ? "Initial booking advance" : "Balance collection"));
        setPayMethod(paymentMethods[0]?.value ?? "bank_transfer");
        setPayRef("");
        setPayDate(new Date().toISOString().split("T")[0]);
        setShowAddPayment(true);
    };

    const handleRecordMilestone = (fin: TripFinancial, milestone: PaymentMilestone) => {
        const milestoneAmount = Math.round(fin.clientPrice * (milestone.percentage / 100));
        const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
        const balance = Math.max(0, fin.clientPrice - totalPaid);
        const amt = Math.min(milestoneAmount, balance > 0 ? balance : milestoneAmount);

        let mappedType = "partial";
        const lowerLabel = milestone.label.toLowerCase();
        if (lowerLabel.includes("advance") || lowerLabel.includes("initial") || lowerLabel.includes("deposit")) {
            mappedType = "advance";
        } else if (lowerLabel.includes("final") || lowerLabel.includes("last") || lowerLabel.includes("balance")) {
            mappedType = "final";
        }

        handleOpen(fin, {
            prefillAmount: amt,
            prefillType: mappedType,
            prefillNotes: `Milestone payment: ${milestone.label} (${milestone.percentage}%)`,
        });
    };

    const handleSubmit = () => {
        if (!selectedTripFin || !payAmt) return;
        const amountNum = parseFloat(payAmt);
        if (isNaN(amountNum) || amountNum <= 0) return;

        addPayment(selectedTripFin.itineraryId, {
            itineraryId: selectedTripFin.itineraryId,
            amount: amountNum,
            date: payDate || new Date().toISOString(),
            method: payMethod,
            type: payType,
            reference: payRef,
            notes: payNotes,
        });
    };

    // Filtered list of trips
    const filteredFinancials = useMemo(() => {
        return financials.filter((fin) => {
            const matchesSearch =
                fin.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.tripTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.destination.toLowerCase().includes(searchQuery.toLowerCase());

            if (!matchesSearch) return false;

            const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
            const isPaid = totalPaid >= fin.clientPrice && fin.clientPrice > 0;

            if (statusFilter === "paid") return isPaid;
            if (statusFilter === "pending") return !isPaid;
            return true;
        });
    }, [financials, searchQuery, statusFilter]);

    return (
        <>
            <div className="space-y-5">
                {/* Header with Search & Quick Filters */}
                <ScrollDockToolbar
                    dockId="crm-finance-payments-toolbar"
                    hasFilters
                    activeFilterCount={statusFilter !== "all" ? 1 : 0}
                >
                    {({ mode, inputRef, tabFocusable, filtersExpanded, toggleFilters, activeFilterCount }) => {
                        const tabIndex = tabFocusable ? undefined : -1;
                        const isCompact = mode === "docked";

                        return (
                            <div
                                className={cn(
                                    !isCompact &&
                                        "bg-white/70 dark:bg-white/[0.035] border border-slate-200/90 dark:border-white/[0.08] p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-[0_6px_28px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.45)]"
                                )}
                            >
                                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                                    <div className="group relative flex-1 min-w-[180px]">
                                        <StitchIcon
                                            name="search"
                                            size={17}
                                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                        />
                                        <Input
                                            ref={inputRef}
                                            tabIndex={tabIndex}
                                            placeholder="Search by client, trip title, or destination..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className={cn(
                                                "pl-10 pr-9 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/20 h-9 sm:h-10",
                                                isCompact
                                                    ? "bg-white/85 dark:bg-white/[0.06] border-slate-200/90 dark:border-white/10"
                                                    : "bg-slate-100/80 dark:bg-black/40 border-slate-200/80 dark:border-white/10"
                                            )}
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                tabIndex={tabIndex}
                                                onClick={() => setSearchQuery("")}
                                                aria-label="Clear search"
                                                title="Clear search"
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                            >
                                                <StitchIcon name="close" size={15} />
                                            </button>
                                        )}
                                    </div>

                                    <FilterToggleButton
                                        expanded={filtersExpanded}
                                        onToggle={toggleFilters}
                                        activeCount={activeFilterCount}
                                        tabFocusable={tabFocusable}
                                        className="h-9 sm:h-10"
                                    />
                                </div>

                                {filtersExpanded && (
                                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                        <div className="flex items-center gap-1 bg-slate-100/90 dark:bg-white/[0.04] p-1 rounded-xl border border-slate-200/80 dark:border-white/10">
                                            {(
                                                [
                                                    { key: "all", icon: "apps", label: "All Trips" },
                                                    { key: "pending", icon: "schedule", label: "Pending" },
                                                    { key: "paid", icon: "check_circle", label: "Paid" },
                                                ] as const
                                            ).map((st) => (
                                                <button
                                                    key={st.key}
                                                    type="button"
                                                    tabIndex={tabIndex}
                                                    onClick={() => setStatusFilter(st.key)}
                                                    className={cn(
                                                        "px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5",
                                                        statusFilter === st.key
                                                            ? "bg-white dark:bg-primary/20 text-primary dark:text-white font-semibold shadow-sm"
                                                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                                                    )}
                                                >
                                                    <StitchIcon name={st.icon} size={14} />
                                                    <span>{st.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                        {statusFilter !== "all" && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                tabIndex={tabIndex}
                                                onClick={() => setStatusFilter("all")}
                                                aria-label="Clear filter"
                                                title="Clear filter"
                                                className="h-9 w-9 p-0 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl cursor-pointer transition-colors ml-auto"
                                            >
                                                <StitchIcon name="filter_alt_off" size={16} />
                                            </Button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    }}
                </ScrollDockToolbar>

                {/* List of Trip Payment Cards */}
                <div className="space-y-4">
                    {filteredFinancials.map((fin) => {
                        const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
                        const balance = Math.max(0, fin.clientPrice - totalPaid);
                        const paidPct = fin.clientPrice > 0 ? (totalPaid / fin.clientPrice) * 100 : 0;
                        const isFullyPaid = paidPct >= 100 && fin.clientPrice > 0;

                        // Fallback milestone schedule if none configured in the-lab
                        const effectiveMilestones: PaymentMilestone[] = fin.milestones?.length > 0
                            ? fin.milestones
                            : [
                                { label: "Advance Deposit", percentage: 30, daysBeforeTrip: 30 },
                                { label: "Final Balance", percentage: 70, daysBeforeTrip: 10 },
                            ];

                        return (
                            <div
                                key={fin.tripId || fin.itineraryId}
                                className="bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] hover:border-primary/40 dark:hover:border-white/[0.15] transition-all rounded-2xl p-5 space-y-4 shadow-xl"
                            >
                                {/* Trip Header */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.06] pb-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-white tracking-wide">
                                                {fin.clientName}
                                            </span>
                                            {fin.clientEmail && (
                                                <span className="text-xs text-slate-600 dark:text-gray-400 font-mono bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 px-2 py-0.5 rounded">
                                                    {fin.clientEmail}
                                                </span>
                                            )}
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    "text-[10px] uppercase font-semibold tracking-wider px-2 py-0.5",
                                                    fin.status === "booked" || fin.status === "confirmed"
                                                        ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                                        : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20"
                                                )}
                                            >
                                                {fin.status}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-slate-600 dark:text-gray-400">
                                            {fin.tripTitle} · <span className="text-slate-800 dark:text-gray-300 font-medium">{fin.destination}</span>
                                            {fin.startDate && (
                                                <span className="ml-2 text-slate-500 dark:text-gray-500">
                                                    (Travel: {new Date(fin.startDate).toLocaleDateString()})
                                                </span>
                                            )}
                                        </p>
                                    </div>

                                    <div className="text-left sm:text-right flex sm:flex-col items-baseline sm:items-end justify-between gap-1">
                                        <div className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                                            {fm(fin.clientPrice, fin.currency)}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <span
                                                className={cn(
                                                    "text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1",
                                                    isFullyPaid
                                                        ? "bg-green-500/15 text-green-700 dark:text-green-400 border border-green-500/30"
                                                        : paidPct > 0
                                                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                                                        : "bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30"
                                                )}
                                            >
                                                {isFullyPaid ? (
                                                    <>
                                                        <CheckCircle2 className="w-3 h-3" /> Fully Paid
                                                    </>
                                                ) : (
                                                    <>
                                                        <Clock className="w-3 h-3" /> {paidPct.toFixed(0)}% collected ({fm(balance, fin.currency)} due)
                                                    </>
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Progress Bar */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-gray-400 font-medium">
                                        <span>Collected: <strong className="text-emerald-600 dark:text-green-400">{fm(totalPaid, fin.currency)}</strong></span>
                                        <span>Total: <strong className="text-slate-900 dark:text-white">{fm(fin.clientPrice, fin.currency)}</strong></span>
                                    </div>
                                    <div className="h-2 bg-slate-200 dark:bg-black/40 rounded-full overflow-hidden p-0.5 border border-slate-300 dark:border-white/5">
                                        <div
                                            className={cn(
                                                "h-full rounded-full transition-all duration-700",
                                                isFullyPaid ? "bg-gradient-to-r from-emerald-500 to-green-400" : paidPct > 50 ? "bg-gradient-to-r from-blue-500 to-purple-500" : "bg-gradient-to-r from-amber-500 to-orange-400"
                                            )}
                                            style={{ width: `${Math.min(paidPct, 100)}%` }}
                                        />
                                    </div>
                                </div>

                                {/* Milestone Suggestions (Autofill One-Click Action) */}
                                {effectiveMilestones.length > 0 && (
                                    <div className="bg-primary/10 border border-primary/20 rounded-xl p-3 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                                <Sparkles className="w-3.5 h-3.5 text-primary" />
                                                <span>Payment Milestones (from The Lab)</span>
                                            </div>
                                            <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium">Click to record instant payment</span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                            {effectiveMilestones.map((m, idx) => {
                                                const milestoneAmt = Math.round(fin.clientPrice * (m.percentage / 100));
                                                const cumPercentage = effectiveMilestones
                                                    .slice(0, idx + 1)
                                                    .reduce((sum, item) => sum + item.percentage, 0);
                                                const cumAmount = Math.round(fin.clientPrice * (cumPercentage / 100));
                                                const hasNoteMatch = fin.payments.some((p) =>
                                                    p.notes?.toLowerCase().includes(m.label.toLowerCase())
                                                );
                                                const isRecorded =
                                                    hasNoteMatch ||
                                                    totalPaid >= cumAmount ||
                                                    (fin.clientPrice > 0 && totalPaid >= fin.clientPrice);

                                                return (
                                                    <div
                                                        key={idx}
                                                        className={cn(
                                                            "rounded-xl p-2.5 flex flex-col justify-between gap-2 transition-all group border",
                                                            isRecorded
                                                                ? "bg-emerald-500/10 dark:bg-emerald-950/20 border-emerald-500/30"
                                                                : "bg-white/60 dark:bg-black/40 border-slate-200 dark:border-primary/20 hover:border-primary/50"
                                                        )}
                                                    >
                                                        <div>
                                                            <div className="flex items-center justify-between text-xs">
                                                                <span className={cn("font-semibold", isRecorded ? "text-emerald-700 dark:text-emerald-300" : "text-slate-900 dark:text-white")}>
                                                                    {m.label}
                                                                </span>
                                                                <span className={cn("font-bold text-[11px]", isRecorded ? "text-emerald-600 dark:text-emerald-400" : "text-primary")}>
                                                                    {m.percentage}%
                                                                </span>
                                                            </div>
                                                            <div className={cn("text-sm font-bold mt-0.5", isRecorded ? "text-emerald-700 dark:text-emerald-200" : "text-slate-900 dark:text-white")}>
                                                                {fm(milestoneAmt, fin.currency)}
                                                            </div>
                                                            {m.dueDate && (
                                                                <p className="text-[10px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                                                    Due: {new Date(m.dueDate).toLocaleDateString()}
                                                                </p>
                                                            )}
                                                        </div>
                                                        {isRecorded ? (
                                                            <div className="h-6 text-[11px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold flex items-center justify-center w-full rounded-lg gap-1">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                                                <span>Recorded</span>
                                                            </div>
                                                        ) : (
                                                            <Button
                                                                size="sm"
                                                                variant="secondary"
                                                                className="h-6 text-[11px] bg-primary/20 hover:bg-primary text-slate-900 dark:text-white border border-primary/40 font-bold transition-all justify-center w-full rounded-lg cursor-pointer"
                                                                onClick={() => handleRecordMilestone(fin, m)}
                                                            >
                                                                <span>Record {fm(milestoneAmt, fin.currency)}</span>
                                                                <ArrowRight className="w-3 h-3 ml-1" />
                                                            </Button>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Recorded Payments List */}
                                {fin.payments.length > 0 && (
                                    <div className="space-y-2">
                                        <p className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-wider">
                                            Recorded Transactions ({fin.payments.length})
                                        </p>
                                        <div className="grid grid-cols-1 gap-1.5">
                                            {fin.payments.map((p) => (
                                                <div
                                                    key={p.id}
                                                    className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.05] rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors"
                                                >
                                                    <div className="flex items-center gap-2.5 flex-wrap">
                                                        <Badge variant="secondary" className="bg-primary/15 text-primary border border-primary/30 text-[10px] capitalize font-bold">
                                                            {p.type}
                                                        </Badge>
                                                        <span className="text-slate-800 dark:text-zinc-200 font-semibold capitalize">
                                                            {p.method.replace("_", " ")}
                                                        </span>
                                                        {p.reference && (
                                                            <span className="text-slate-600 dark:text-zinc-400 font-mono text-[11px]">
                                                                Ref: #{p.reference}
                                                            </span>
                                                        )}
                                                        {p.notes && (
                                                            <span className="text-slate-600 dark:text-zinc-400 italic text-[11px]">
                                                                "{p.notes}"
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-3 shrink-0">
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                                            +{fm(p.amount, fin.currency)}
                                                        </span>
                                                        <span className="text-slate-600 dark:text-zinc-400 text-[11px]">
                                                            {new Date(p.date).toLocaleDateString()}
                                                        </span>
                                                        <button
                                                            onClick={() => deletePayment(fin.itineraryId, p.id)}
                                                            className="text-slate-600 dark:text-zinc-400 hover:text-red-400 p-1 transition-colors cursor-pointer"
                                                            title="Delete Payment"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Action Buttons */}
                                <div className="flex items-center gap-2 pt-1">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className={cn(
                                            "h-8 text-xs border-slate-200 dark:border-white/20 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white font-bold flex-1 shadow-sm transition-all rounded-xl",
                                            isFullyPaid ? "opacity-60 cursor-not-allowed hover:bg-slate-100 dark:hover:bg-white/10" : "hover:bg-slate-200 dark:hover:bg-white/20 cursor-pointer"
                                        )}
                                        disabled={isFullyPaid}
                                        onClick={() => handleOpen(fin)}
                                    >
                                        {isFullyPaid ? (
                                            <>
                                                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-600 dark:text-emerald-400" />
                                                <span>Fully Paid</span>
                                            </>
                                        ) : (
                                            <>
                                                <Plus className="w-3.5 h-3.5 mr-1.5 text-slate-900 dark:text-white" />
                                                <span>Record Payment</span>
                                            </>
                                        )}
                                    </Button>

                                    {!isFullyPaid && balance > 0 && (
                                        <Button
                                            size="sm"
                                            className="h-8 text-xs bg-emerald-500/20 hover:bg-emerald-600 text-emerald-800 dark:text-white font-bold border border-emerald-500/40 transition-all shrink-0 rounded-xl cursor-pointer"
                                            onClick={() => handleOpen(fin, {
                                                prefillAmount: balance,
                                                prefillType: "final",
                                                prefillNotes: "Full settlement of remaining balance",
                                            })}
                                        >
                                            <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                                            <span>Collect Balance ({fm(balance, fin.currency)})</span>
                                        </Button>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {filteredFinancials.length === 0 && (
                        <div className="text-center py-16 bg-white/60 dark:bg-white/[0.01] border border-slate-200 dark:border-white/5 rounded-2xl space-y-2">
                            <p className="text-sm text-slate-600 dark:text-gray-400 font-medium">No trips matched your search filter.</p>
                            <p className="text-xs text-slate-500 dark:text-gray-600">Try adjusting your search or add itineraries in The Lab.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Smart Add Payment Dialog */}
            <Dialog open={showAddPayment} onOpenChange={setShowAddPayment}>
                <DialogContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white sm:max-w-[460px] shadow-2xl rounded-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                            <CreditCard className="w-4 h-4 text-primary" />
                            Record Client Payment
                        </DialogTitle>
                        <DialogDescription className="text-slate-600 dark:text-zinc-400 text-xs">
                            {selectedTripFin
                                ? `${selectedTripFin.clientName} · ${selectedTripFin.tripTitle}`
                                : "Autofilled from itinerary metadata"}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedTripFin && (
                        <div className="space-y-4 py-2">
                            {/* Summary strip */}
                            <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-xl p-3 text-center text-xs">
                                <div>
                                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 uppercase font-semibold">Package</p>
                                    <p className="font-bold text-slate-900 dark:text-white">{fm(selectedTripFin.clientPrice, selectedTripFin.currency)}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 uppercase font-semibold">Collected</p>
                                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                                        {fm(selectedTripFin.payments.reduce((s, p) => s + p.amount, 0), selectedTripFin.currency)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 uppercase font-semibold">Due</p>
                                    <p className="font-bold text-amber-600 dark:text-amber-400">
                                        {fm(
                                            Math.max(
                                                0,
                                                selectedTripFin.clientPrice - selectedTripFin.payments.reduce((s, p) => s + p.amount, 0)
                                            ),
                                            selectedTripFin.currency
                                        )}
                                    </p>
                                </div>
                            </div>

                            {/* Amount & Type */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">
                                        Amount ({cs(selectedTripFin.currency)})
                                    </Label>
                                    <Input
                                        type="number"
                                        value={payAmt}
                                        onChange={(e) => setPayAmt(e.target.value)}
                                        className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-9 text-sm focus-visible:ring-primary/50 rounded-xl"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div>
                                    <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">Payment Type</Label>
                                    <Select value={payType} onValueChange={setPayType}>
                                        <SelectTrigger className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-9 text-xs rounded-xl">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                                            {paymentTypes.map((pt) => (
                                                <SelectItem key={pt.value} value={pt.value} className="text-xs">
                                                    {pt.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            {/* Method & Date */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">Payment Method</Label>
                                    <Select value={payMethod} onValueChange={setPayMethod}>
                                        <SelectTrigger className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-9 text-xs rounded-xl">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                                            {paymentMethods.map((pm) => (
                                                <SelectItem key={pm.value} value={pm.value} className="text-xs">
                                                    {pm.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div>
                                    <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">Payment Date</Label>
                                    <GlassDatePicker
                                        value={payDate}
                                        onChange={setPayDate}
                                        placeholder="Select payment date"
                                        className="w-full bg-white/60 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 h-9 px-3 text-xs rounded-xl"
                                    />
                                </div>
                            </div>

                            {/* Reference # */}
                            <div>
                                <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">Reference / Transaction ID</Label>
                                <Input
                                    value={payRef}
                                    onChange={(e) => setPayRef(e.target.value)}
                                    className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-9 text-xs rounded-xl"
                                    placeholder="e.g. UPI Ref / Bank UTR / Receipt #"
                                />
                            </div>

                            {/* Notes */}
                            <div>
                                <Label className="text-xs text-slate-700 dark:text-zinc-300 font-semibold mb-1.5 block">Notes / Description</Label>
                                <Input
                                    value={payNotes}
                                    onChange={(e) => setPayNotes(e.target.value)}
                                    className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-9 text-xs rounded-xl"
                                    placeholder="Optional notes or milestone description"
                                />
                            </div>
                        </div>
                    )}

                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            className="border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 text-xs h-9 rounded-xl cursor-pointer"
                            onClick={() => setShowAddPayment(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="aurora-gradient text-slate-900 dark:text-white text-xs h-9 font-bold rounded-xl border-none shadow-md hover:brightness-110 cursor-pointer"
                            onClick={handleSubmit}
                        >
                            <Check className="w-3.5 h-3.5 mr-1" />
                            Record Payment
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
