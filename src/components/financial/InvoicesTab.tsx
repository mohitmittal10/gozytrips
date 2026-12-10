"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter,
    DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    FileText, Printer, CheckCircle2,
    Clock, Download, Eye, Building2, User, Calendar,
    RefreshCw
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { ScrollDockToolbar } from "@/components/crm/ScrollDockToolbar";
import { StitchIcon } from "@/components/pdf/logistics-helpers";
import type { TripFinancial } from "@/types/financial";
import type { Currency } from "@/types/pricing";
import { ProfessionalInvoice } from "./ProfessionalInvoice";
import { useAuth } from "@/contexts/auth-context";

interface InvoicesTabProps {
    financials: TripFinancial[];
    cs: (currency?: Currency) => string;
    fm: (amount: number | string, currency?: Currency) => string;
    onRefresh?: () => Promise<void>;
}

export function InvoicesTab({ financials, cs, fm, onRefresh }: InvoicesTabProps) {
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedInvoiceFin, setSelectedInvoiceFin] = useState<TripFinancial | null>(null);
    const [showInvoiceModal, setShowInvoiceModal] = useState(false);
    const invoiceRef = useRef<HTMLDivElement>(null);
    const { user, agencySettings } = useAuth();

    const companyName = agencySettings?.brand_name ?? "GozyTrips";
    const agentName = (agencySettings as any)?.agent_name ?? user?.email?.split("@")[0] ?? "Travel Agent";
    const agentEmail = user?.email ?? "";

    // Keep selected invoice preview synchronized when financials reload
    useEffect(() => {
        if (selectedInvoiceFin) {
            const updated = financials.find(
                (f) => (f.id && f.id === selectedInvoiceFin.id) || f.itineraryId === selectedInvoiceFin.itineraryId
            );
            if (updated) {
                setSelectedInvoiceFin(updated);
            }
        }
    }, [financials, selectedInvoiceFin?.id, selectedInvoiceFin?.itineraryId]);

    const handleRefreshInvoice = useCallback(async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        try {
            if (onRefresh) {
                await onRefresh();
            }
        } finally {
            setTimeout(() => setIsRefreshing(false), 500);
        }
    }, [isRefreshing, onRefresh]);

    const filteredFinancials = useMemo(() => {
        return financials.filter(
            (fin) =>
                fin.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.tripTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
                fin.destination.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (fin.clientEmail && fin.clientEmail.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }, [financials, searchQuery]);

    const handleOpenInvoicePreview = (fin: TripFinancial) => {
        setSelectedInvoiceFin(fin);
        setShowInvoiceModal(true);
    };

    const handleDirectPrint = useCallback((fin: TripFinancial) => {
        const htmlContent = renderToStaticMarkup(
            <ProfessionalInvoice
                fin={fin}
                lineItems={fin.lineItems}
                fm={fm}
                cs={cs}
                companyName={companyName}
                agentName={agentName}
                agentEmail={agentEmail}
                gstNumber={(agencySettings as any)?.gst_number || ""}
            />
        );

        const win = window.open("", "_blank", "width=900,height=700");
        if (!win) return;

        win.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Invoice — ${fin.clientName || "GozyTrips"}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: 'Inter', 'Segoe UI', sans-serif; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @page { size: A4; margin: 0; }
      @media print {
        body { margin: 0; }
        #printable-invoice { page-break-inside: avoid; }
      }
    </style>
  </head>
  <body>${htmlContent}</body>
</html>`);
        win.document.close();
        win.focus();
        setTimeout(() => {
            win.print();
            win.close();
        }, 600);
    }, [fm, cs, companyName, agentName, agentEmail]);

    const handlePrintInvoice = useCallback(() => {
        const el = invoiceRef.current;
        if (!el) return;

        const printContent = el.outerHTML;
        const win = window.open("", "_blank", "width=900,height=700");
        if (!win) return;

        win.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Invoice — ${selectedInvoiceFin?.clientName ?? "GozyTrips"}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: 'Inter', 'Segoe UI', sans-serif; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @page { size: A4; margin: 0; }
      @media print {
        body { margin: 0; }
        #printable-invoice { page-break-inside: avoid; }
      }
    </style>
  </head>
  <body>${printContent}</body>
</html>`);
        win.document.close();
        win.focus();
        setTimeout(() => {
            win.print();
            win.close();
        }, 600);
    }, [selectedInvoiceFin]);

    return (
        <>
            <div className="space-y-5">
                {/* Search & Header */}
                <ScrollDockToolbar dockId="crm-finance-invoices-toolbar">
                    {({ mode, inputRef, tabFocusable }) => {
                        const tabIndex = tabFocusable ? undefined : -1;
                        const isCompact = mode === "docked";

                        return (
                            <div
                                className={cn(
                                    "flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5",
                                    !isCompact &&
                                        "bg-white/70 dark:bg-white/[0.035] border border-slate-200/90 dark:border-white/[0.08] p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-[0_6px_28px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.45)]"
                                )}
                            >
                                <div className="group relative flex-1">
                                    <StitchIcon
                                        name="search"
                                        size={17}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 group-focus-within:text-primary transition-colors pointer-events-none"
                                    />
                                    <Input
                                        ref={inputRef}
                                        tabIndex={tabIndex}
                                        placeholder="Search invoices by client, email, or trip..."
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
                                <div
                                    title={`${filteredFinancials.length} invoices`}
                                    className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-zinc-300 bg-slate-100/90 dark:bg-white/[0.05] px-3 h-9 sm:h-10 rounded-xl border border-slate-200/80 dark:border-white/10 shrink-0 font-semibold"
                                >
                                    <StitchIcon name="description" size={15} className="text-primary" />
                                    <span>{filteredFinancials.length}</span>
                                </div>
                            </div>
                        );
                    }}
                </ScrollDockToolbar>

                {/* Grid of Invoice Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredFinancials.map((fin) => {
                        const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
                        const balance = fin.clientPrice - totalPaid;
                        const isFullyPaid = balance <= 0 && fin.clientPrice > 0;
                        const paidPct = fin.clientPrice > 0 ? Math.min((totalPaid / fin.clientPrice) * 100, 100) : 0;

                        return (
                            <div
                                key={fin.tripId || fin.itineraryId}
                                className="bg-white/60 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] hover:border-primary/40 dark:hover:border-white/[0.15] transition-all rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between"
                            >
                                {/* Card Top accent */}
                                <div className={cn(
                                    "h-1 w-full",
                                    isFullyPaid ? "bg-gradient-to-r from-emerald-500 to-green-400" : "bg-gradient-to-r from-amber-500 to-orange-400"
                                )} />

                                <div className="p-5 space-y-4 flex-1">
                                    {/* Header Row */}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <p className="text-sm font-bold text-slate-900 dark:text-white">{fin.clientName}</p>
                                            </div>
                                            {fin.clientEmail && (
                                                <p className="text-[11px] text-slate-500 dark:text-zinc-500 font-mono">{fin.clientEmail}</p>
                                            )}
                                            <p className="text-xs text-slate-700 dark:text-zinc-300 mt-1 font-medium">
                                                {fin.tripTitle} <span className="text-slate-400 dark:text-zinc-500">·</span> <span className="text-slate-800 dark:text-zinc-300">{fin.destination}</span>
                                            </p>
                                            {fin.startDate && (
                                                <p className="text-[11px] text-slate-500 dark:text-zinc-500 flex items-center gap-1 mt-0.5">
                                                    <Calendar className="w-3 h-3" />
                                                    {new Date(fin.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                    {fin.endDate && ` – ${new Date(fin.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
                                                </p>
                                            )}
                                        </div>
                                        <Badge
                                            variant="secondary"
                                            className={cn(
                                                "text-[10px] font-bold border shrink-0 uppercase tracking-wider",
                                                isFullyPaid
                                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                                    : totalPaid > 0
                                                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                                                    : "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30"
                                            )}
                                        >
                                            {isFullyPaid ? "Paid" : totalPaid > 0 ? "Partial" : "Unpaid"}
                                        </Badge>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-[11px]">
                                            <span className="text-slate-600 dark:text-zinc-400">Collected: <strong className="text-emerald-600 dark:text-emerald-400">{fm(totalPaid, fin.currency)}</strong></span>
                                            <span className="text-slate-600 dark:text-zinc-400">Total: <strong className="text-slate-900 dark:text-white">{fm(fin.clientPrice, fin.currency)}</strong></span>
                                        </div>
                                        <div className="h-1.5 bg-slate-200 dark:bg-white/5 rounded-full overflow-hidden border border-slate-300 dark:border-white/5">
                                            <div
                                                className={cn("h-full rounded-full transition-all duration-700", isFullyPaid ? "bg-emerald-600 dark:bg-emerald-500" : "bg-amber-500")}
                                                style={{ width: `${paidPct}%` }}
                                            />
                                        </div>
                                        {!isFullyPaid && balance > 0 && (
                                            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold text-right">
                                                {fm(Math.max(0, balance), fin.currency)} outstanding
                                            </p>
                                        )}
                                    </div>

                                    {/* Financial Breakdown */}
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        {[
                                            { label: "Package", value: fm(fin.clientPrice, fin.currency), color: "text-slate-900 dark:text-white" },
                                            { label: "Received", value: fm(totalPaid, fin.currency), color: "text-emerald-600 dark:text-emerald-400" },
                                            { label: "Outstanding", value: fm(Math.max(0, balance), fin.currency), color: balance > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400" },
                                        ].map(({ label, value, color }) => (
                                            <div key={label} className="p-2 bg-slate-100 dark:bg-black/30 border border-slate-200 dark:border-white/5 rounded-xl">
                                                <p className="text-[9px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider font-bold">{label}</p>
                                                <p className={cn("text-xs font-bold mt-0.5", color)}>{value}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-2 p-5 pt-0">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="h-9 text-xs bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-900 dark:text-white border border-slate-200 dark:border-white/15 flex-1 transition-all font-semibold rounded-xl cursor-pointer"
                                        onClick={() => handleOpenInvoicePreview(fin)}
                                    >
                                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                                        <span>Preview Invoice</span>
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="h-9 text-xs bg-primary/15 hover:bg-primary text-primary hover:text-slate-900 dark:hover:text-white border border-primary/30 transition-all font-semibold rounded-xl cursor-pointer px-3"
                                        onClick={() => handleDirectPrint(fin)}
                                        title="Print / Save as PDF"
                                    >
                                        <Printer className="w-3.5 h-3.5" />
                                    </Button>
                                </div>
                            </div>
                        );
                    })}

                    {filteredFinancials.length === 0 && (
                        <div className="col-span-full text-center py-16 bg-white/60 dark:bg-white/[0.01] border border-slate-200 dark:border-white/5 rounded-2xl space-y-2">
                            <FileText className="w-10 h-10 text-slate-400 dark:text-zinc-600 mx-auto mb-3" />
                            <p className="text-sm text-slate-600 dark:text-gray-400 font-medium">No invoices matched your search.</p>
                            <p className="text-xs text-slate-500 dark:text-gray-600">Try adjusting your search or add trips in The Lab.</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Professional Invoice Preview Modal */}
            <Dialog open={showInvoiceModal} onOpenChange={setShowInvoiceModal}>
                <DialogContent className="bg-white dark:bg-[#0c0c0e]/98 backdrop-blur-2xl border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white w-full sm:max-w-[860px] max-h-[90vh] overflow-y-auto shadow-2xl p-0 rounded-2xl">
                    {/* Modal Header */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10 sticky top-0 bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-xl z-10">
                        <div>
                            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                                <FileText className="w-4 h-4 text-primary" />
                                Professional Invoice
                            </DialogTitle>
                            <DialogDescription className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                                {selectedInvoiceFin?.clientName} · {selectedInvoiceFin?.tripTitle}
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="w-9 h-9 rounded-xl bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 cursor-pointer transition-all"
                                onClick={handleRefreshInvoice}
                                title="Refresh Invoice"
                            >
                                <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin text-primary")} />
                            </Button>
                            <Button
                                className="aurora-gradient text-slate-900 dark:text-white text-xs h-9 font-bold rounded-xl border-none hover:brightness-110 cursor-pointer flex items-center gap-2 px-4"
                                onClick={handlePrintInvoice}
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print / Save as PDF
                            </Button>
                        </div>
                    </div>

                    {/* Invoice Preview */}
                    <div className="p-6">
                        {/* Paper shadow wrapper */}
                        <div style={{
                            boxShadow: "0 20px 60px rgba(0,0,0,0.15), 0 4px 16px rgba(0,0,0,0.1)",
                            borderRadius: "4px",
                            overflow: "hidden",
                        }}>
                            {selectedInvoiceFin && (
                                <ProfessionalInvoice
                                    ref={invoiceRef}
                                    fin={selectedInvoiceFin}
                                    lineItems={selectedInvoiceFin.lineItems}
                                    fm={fm}
                                    cs={cs}
                                    companyName={companyName}
                                    agentName={agentName}
                                    agentEmail={agentEmail}
                                    gstNumber={(agencySettings as any)?.gst_number || ""}
                                />
                            )}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
