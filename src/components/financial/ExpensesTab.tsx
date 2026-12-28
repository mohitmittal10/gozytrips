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
    Plus, Trash2, Sparkles, Check, ArrowDownToLine, Hotel,
    Plane, Car, TrendingUp, AlertTriangle, CheckCircle2
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { ScrollDockToolbar } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import { CRM_UI } from "@/app/(site)/crm/config/crm-ui";
import { CrmEmptyState } from "@/app/(site)/crm/components/CrmPrimitives";
import type { TripFinancial, Expense, SuggestedExpense } from "@/types/financial";
import type { Currency } from "@/types/pricing";

interface ExpensesTabProps {
    financials: TripFinancial[];
    expenseCategories: { value: string; label: string }[];
    totalExpenses: number;
    cs: (currency?: Currency) => string;
    fm: (amount: number | string, currency?: Currency) => string;
    selectedTripFin: TripFinancial | null;
    setSelectedTripFin: (fin: TripFinancial | null) => void;
    showAddExpense: boolean;
    setShowAddExpense: (v: boolean) => void;
    addExpense: (itineraryId: string, expense: Omit<Expense, "id">) => Promise<void>;
    addExpensesBatch?: (itineraryId: string, expenses: Omit<Expense, "id">[]) => Promise<void>;
    deleteExpense: (itineraryId: string, expenseId: string) => Promise<void>;
}

export function ExpensesTab({
    financials,
    expenseCategories,
    totalExpenses,
    cs,
    fm,
    selectedTripFin,
    setSelectedTripFin,
    showAddExpense,
    setShowAddExpense,
    addExpense,
    addExpensesBatch,
    deleteExpense,
}: ExpensesTabProps) {
    const [searchQuery, setSearchQuery] = useState("");
    const [expAmt, setExpAmt] = useState("");
    const [expCat, setExpCat] = useState(expenseCategories[0]?.value ?? "hotel");
    const [expVendor, setExpVendor] = useState("");
    const [expDesc, setExpDesc] = useState("");
    const [expDate, setExpDate] = useState(new Date().toISOString().split("T")[0]);
    const [expIsPaid, setExpIsPaid] = useState(true);

    // Keep default category in sync with DB-sourced options
    useEffect(() => {
        if (expenseCategories.length > 0) setExpCat(expenseCategories[0].value);
    }, [expenseCategories]);

    const resetForm = () => {
        setExpAmt("");
        setExpCat(expenseCategories[0]?.value ?? "hotel");
        setExpVendor("");
        setExpDesc("");
        setExpDate(new Date().toISOString().split("T")[0]);
        setExpIsPaid(true);
    };

    const handleOpen = (fin: TripFinancial) => {
        setSelectedTripFin(fin);
        resetForm();
        setShowAddExpense(true);
    };

    const handleSubmit = () => {
        if (!selectedTripFin || !expAmt) return;
        const amountNum = parseFloat(expAmt);
        if (isNaN(amountNum) || amountNum <= 0) return;

        addExpense(selectedTripFin.itineraryId, {
            itineraryId: selectedTripFin.itineraryId,
            amount: amountNum,
            date: expDate || new Date().toISOString(),
            category: expCat,
            vendor: expVendor || "Vendor",
            description: expDesc || "Trip cost item",
            isPaid: expIsPaid,
        });
        setShowAddExpense(false);
    };

    // Filter trips by search
    const filteredFinancials = useMemo(() => {
        return financials.filter((fin) => {
            return (
                fin.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.tripTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.expenses.some((e) => e.vendor.toLowerCase().includes(searchQuery.toLowerCase()))
            );
        });
    }, [financials, searchQuery]);

    const getCategoryIcon = (cat: string) => {
        switch (cat) {
            case "hotel": return <Hotel className="w-3.5 h-3.5" />;
            case "flight": return <Plane className="w-3.5 h-3.5" />;
            case "transport": return <Car className="w-3.5 h-3.5" />;
            default: return <TrendingUp className="w-3.5 h-3.5" />;
        }
    };

    return (
        <>
            <div className="space-y-3.5">
                {/* Header & Search Bar */}
                <ScrollDockToolbar dockId="crm-finance-expenses-toolbar">
                    {({ mode, inputRef, tabFocusable }) => {
                        const tabIndex = tabFocusable ? undefined : -1;
                        const isCompact = mode === "docked";

                        return (
                            <div
                                className={cn(
                                    "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2",
                                    !isCompact && CRM_UI.toolbarCard
                                )}
                            >
                                <div className="group relative flex-1 min-w-[160px]">
                                    <StitchIcon
                                        name="search"
                                        size={15}
                                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                    />
                                    <Input
                                        ref={inputRef}
                                        tabIndex={tabIndex}
                                        placeholder="Search by client, trip, or vendor..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className={cn(
                                            CRM_UI.controlInput,
                                            "h-8",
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
                                            className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <StitchIcon name="close" size={14} />
                                        </button>
                                    )}
                                </div>
                                <div
                                    title="Total Tracked Expenses"
                                    className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-zinc-300 bg-slate-100/90 dark:bg-white/[0.05] px-2.5 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 shrink-0 tabular-nums"
                                >
                                    <StitchIcon name="receipt_long" size={14} className="text-red-500 dark:text-red-400" />
                                    <strong className="text-red-500 dark:text-red-400 font-bold">{fm(totalExpenses)}</strong>
                                </div>
                            </div>
                        );
                    }}
                </ScrollDockToolbar>

                {/* List of Trip Expense Cards */}
                <div className="space-y-3">
                    {filteredFinancials.map((fin) => {
                        const totalExp = fin.expenses.reduce((s, e) => s + e.amount, 0);
                        const netProfit = fin.clientPrice - totalExp;
                        const margin = fin.clientPrice > 0 ? (netProfit / fin.clientPrice) * 100 : 0;

                        return (
                            <div
                                key={fin.tripId || fin.itineraryId}
                                className={cn(CRM_UI.surfaceCard, "hover:border-primary/40 transition-all p-3.5 space-y-2.5")}
                            >
                                {/* Header */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.06] pb-2.5 min-w-0">
                                    <div className="space-y-0.5 min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                            <span className="text-xs font-bold text-slate-900 dark:text-white tracking-tight truncate max-w-[200px]">
                                                {fin.clientName}
                                            </span>
                                            <span className="text-[11px] text-slate-600 dark:text-gray-400 truncate max-w-[220px]">· {fin.tripTitle}</span>
                                            <Badge
                                                variant="outline"
                                                className={cn(
                                                    "text-[9px] uppercase font-semibold tracking-wider px-1.5 py-0 leading-4",
                                                    fin.status === "booked" || fin.status === "confirmed"
                                                        ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/20"
                                                        : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20"
                                                )}
                                            >
                                                {fin.status}
                                            </Badge>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-gray-500 truncate">
                                            Destination: <span className="text-slate-700 dark:text-gray-300 font-medium">{fin.destination}</span>
                                            {fin.startDate && (
                                                <span className="ml-1.5 tabular-nums">({new Date(fin.startDate).toLocaleDateString()})</span>
                                            )}
                                        </p>
                                    </div>

                                    {/* Financial Summary Strip */}
                                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 text-[11px] sm:text-right shrink-0 tabular-nums">
                                        <div>
                                            <p className="text-[9px] text-slate-500 uppercase font-semibold">Client Price</p>
                                            <p className="font-bold text-slate-900 dark:text-white">{fm(fin.clientPrice, fin.currency)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] text-slate-500 uppercase font-semibold">Vendor Costs</p>
                                            <p className="font-bold text-red-500 dark:text-red-400">-{fm(totalExp, fin.currency)}</p>
                                        </div>
                                        <div className="border-l border-slate-200 dark:border-white/10 pl-3">
                                            <p className="text-[9px] text-slate-500 uppercase font-semibold">Net Margin</p>
                                            <p className={cn("font-bold", margin >= 20 ? "text-emerald-600 dark:text-emerald-400" : margin > 0 ? "text-amber-600 dark:text-amber-400" : "text-red-500 dark:text-red-400")}>
                                                {margin.toFixed(0)}% ({fm(netProfit, fin.currency)})
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Vendor & Custom Expenses List */}
                                {fin.expenses.length > 0 ? (
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-semibold text-slate-600 dark:text-gray-400 uppercase tracking-wider">
                                            Vendor &amp; Trip Expenses ({fin.expenses.length})
                                        </p>
                                        <div className="grid grid-cols-1 gap-1">
                                            {fin.expenses.map((e) => (
                                                <div
                                                    key={e.id}
                                                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200 dark:border-white/[0.05] rounded-lg text-[11px] hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors min-w-0"
                                                >
                                                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                                                        <Badge variant="secondary" className="bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-white/10 text-[9px] px-1.5 py-0 capitalize font-medium flex items-center gap-1 leading-4">
                                                            {getCategoryIcon(e.category)}
                                                            <span>{e.category}</span>
                                                        </Badge>
                                                        <span className="text-slate-800 dark:text-zinc-200 font-semibold truncate max-w-[160px]">{e.vendor}</span>
                                                        {e.description && (
                                                            <span className="text-slate-600 dark:text-gray-400 truncate max-w-[200px]">· {e.description}</span>
                                                        )}
                                                        {e.isAuto ? (
                                                            <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20 text-[9px] px-1.5 py-0 font-semibold leading-4">
                                                                Auto-synced
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="outline" className="bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20 text-[9px] px-1.5 py-0 font-semibold leading-4">
                                                                Custom
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                                                        <span className="text-red-500 dark:text-red-400 font-bold tabular-nums">
                                                            -{fm(e.amount, fin.currency)}
                                                        </span>
                                                        <span className="text-slate-500 dark:text-gray-500 text-[10px] tabular-nums whitespace-nowrap">
                                                            {new Date(e.date).toLocaleDateString()}
                                                        </span>
                                                        {!e.isAuto && (
                                                            <button
                                                                type="button"
                                                                onClick={() => deleteExpense(fin.itineraryId, e.id)}
                                                                className="text-slate-500 hover:text-red-500 p-0.5 transition-colors cursor-pointer"
                                                                title="Delete Expense"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-[11px] text-slate-500 dark:text-gray-500 italic py-0.5">
                                        No expenses recorded yet. Click &quot;Add Custom Expense&quot; below to add one manually.
                                    </div>
                                )}

                                {/* Add Custom Expense Button */}
                                <div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 text-[11px] border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-900 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-white/10 w-full cursor-pointer rounded-lg font-semibold"
                                        onClick={() => handleOpen(fin)}
                                    >
                                        <Plus className="w-3 h-3 mr-1" />
                                        <span>Add Custom Expense</span>
                                    </Button>
                                </div>
                            </div>
                        );
                    })}

                    {filteredFinancials.length === 0 && (
                        <CrmEmptyState
                            icon={<TrendingUp className="w-8 h-8" />}
                            title="No trips matched your search filter."
                            description="Try searching a different client or itinerary name."
                            compact
                        />
                    )}
                </div>
            </div>

            {/* Smart Add Expense Dialog */}
            <Dialog open={showAddExpense} onOpenChange={setShowAddExpense}>
                <DialogContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white sm:max-w-[420px] shadow-2xl rounded-xl p-4">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-bold text-slate-900 dark:text-white">Add Custom Expense</DialogTitle>
                        <DialogDescription className="text-slate-600 dark:text-gray-400 text-[11px]">
                            {selectedTripFin
                                ? `${selectedTripFin.clientName} · ${selectedTripFin.tripTitle}`
                                : "Add an additional expense for this trip"}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedTripFin && (
                        <div className="space-y-3 py-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <Label className="text-[11px] text-slate-700 dark:text-gray-300 font-semibold mb-1 block">
                                        Amount ({cs(selectedTripFin.currency)})
                                    </Label>
                                    <Input
                                        type="number"
                                        value={expAmt}
                                        onChange={(e) => setExpAmt(e.target.value)}
                                        className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-8 text-xs focus-visible:ring-primary/50 rounded-lg"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div>
                                    <Label className="text-[11px] text-slate-700 dark:text-gray-300 font-semibold mb-1 block">Category</Label>
                                    <Select value={expCat} onValueChange={setExpCat}>
                                        <SelectTrigger className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-8 text-xs rounded-lg">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-white dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-200 dark:border-white/10 text-slate-900 dark:text-white shadow-xl">
                                            {expenseCategories.map((ec) => (
                                                <SelectItem key={ec.value} value={ec.value} className="text-xs">
                                                    {ec.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div>
                                <Label className="text-[11px] text-slate-700 dark:text-gray-300 font-semibold mb-1 block">Vendor / Supplier Name</Label>
                                <Input
                                    value={expVendor}
                                    onChange={(e) => setExpVendor(e.target.value)}
                                    className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-8 text-xs rounded-lg"
                                    placeholder="e.g. Tour Guide, Local Driver, Activity Vendor"
                                />
                            </div>

                            <div>
                                <Label className="text-[11px] text-slate-700 dark:text-gray-300 font-semibold mb-1 block">Description / Details</Label>
                                <Input
                                    value={expDesc}
                                    onChange={(e) => setExpDesc(e.target.value)}
                                    className="bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white h-8 text-xs rounded-lg"
                                    placeholder="e.g. Full day guide allowance, Extra permits, Tips"
                                />
                            </div>

                            <div>
                                <Label className="text-[11px] text-slate-700 dark:text-gray-300 font-semibold mb-1 block">Expense Date</Label>
                                <GlassDatePicker
                                    value={expDate}
                                    onChange={setExpDate}
                                    placeholder="Select expense date"
                                    className="w-full bg-white/60 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 h-8 px-2.5 text-xs rounded-lg"
                                />
                            </div>
                        </div>
                    )}

                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            className="border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-white/10 text-xs h-8 rounded-lg cursor-pointer"
                            onClick={() => setShowAddExpense(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="aurora-gradient text-slate-900 dark:text-white text-xs h-8 font-bold rounded-lg border-none shadow-md hover:brightness-110 cursor-pointer"
                            onClick={handleSubmit}
                        >
                            <Check className="w-3 h-3 mr-1" />
                            Add Custom Expense
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
