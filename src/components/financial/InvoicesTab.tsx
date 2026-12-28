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
import { CRM_UI } from "@/app/(site)/crm/config/crm-ui";
import { CrmEmptyState } from "@/app/(site)/crm/components/CrmPrimitives";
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
            <div className="space-y-3.5">
                {/* Search & Header */}
                <ScrollDockToolbar dockId="crm-finance-invoices-toolbar">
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
                                        placeholder="Search invoices by client, email, or trip..."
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
                                    title={`${filteredFinancials.length} invoices`}
                                    className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-zinc-300 bg-slate-100/90 dark:bg-white/[0.05] px-2.5 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 shrink-0 font-semibold tabular-nums"
                                >
                                    <StitchIcon name="description" size={14} className="text-primary" />
                                    <span>{filteredFinancials.length}</span>
                                </div>
                            </div>
                        );
                    }}
                </ScrollDockToolbar>

                {/* Grid of Invoice Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredFinancials.map((fin) => {
                        const totalPaid = fin.payments.reduce((s, p) => s + p.amount, 0);
                        const balance = fin.clientPrice - totalPaid;
                        const isFullyPaid = balance <= 0 && fin.clientPrice > 0;
                        const paidPct = fin.clientPrice > 0 ? Math.min((totalPaid / fin.clientPrice) * 100, 100) : 0;

                        return (
                            <div
                                key={fin.tripId || fin.itineraryId}
                                className={cn(CRM_UI.surfaceCard, "hover:border-primary/40 transition-all overflow-hidden flex flex-col justify-between")}
                            >
                                {/* Card Top accent */}
                                <div className={cn(
                                    "h-1 w-full",
                                    isFullyPaid ? "bg-gradient-to-r from-emerald-500 to-green-400" : "bg-gradient-to-r from-amber-500 to-orange-400"
                                )} />

                                <div className="p-3.5 space-y-2.5 flex-1 min-w-0">
                                    {/* Header Row */}
                                    <div className="flex items-start justify-between gap-2 min-w-0">
                                        <div className="space-y-0.5 min-w-0 flex-1">
                                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{fin.clientName}</p>
                                            </div>
                                            {fin.clientEmail && (
                                                <p className="text-[10px] text-slate-500 dark:text-zinc-500 font-mono truncate">{fin.clientEmail}</p>
                                            )}
                                            <p className="text-[11px] text-slate-700 dark:text-zinc-300 mt-0.5 font-medium truncate">
                                                {fin.tripTitle} <span className="text-slate-400 dark:text-zinc-500">·</span> <span className="text-slate-800 dark:text-zinc-300">{fin.destination}</span>
                                            </p>
                                            {fin.startDate && (
                                                <p className="text-[10px] text-slate-500 dark:text-zinc-500 flex items-center gap-1 mt-0.5 tabular-nums">
                                                    <Calendar className="w-3 h-3 shrink-0" />
                                                    <span>
                                                        {new Date(fin.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                        {fin.endDate && ` – ${new Date(fin.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
                                                    </span>
                                                </p>
                                            )}
                                        </div>
                                        <Badge
                                            variant="secondary"
                                            className={cn(
                                                "text-[9px] font-bold border shrink-0 uppercase tracking-wider px-1.5 py-0 leading-4",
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
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-[11px] tabular-nums">
                                            <span className="text-slate-600 dark:text-zinc-400">Collected: <strong className="text-emerald-600 dark:text-emerald-400">{fm(totalPaid, fin.currency)}</strong></span>
                                            <span className="text-slate-600 dark:text-zinc-400">Total: <strong className="text-slate-900 dark:text-white">{fm(fin.clientPrice, fin.currency)}</strong></span>
                                        </div>
                                        <div className="h-1.5 bg-slate-200 dark:bg-white/5 rounded-full overflow-hidden border border-slate-300/70 dark:border-white/5">
                                            <div
                                                className={cn("h-full rounded-full transition-all duration-500", isFullyPaid ? "bg-emerald-600 dark:bg-emerald-500" : "bg-amber-500")}
                                                style={{ width: `${paidPct}%` }}
                                            />
                                        </div>
                                        {!isFullyPaid && balance > 0 && (
                                            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold text-right tabular-nums">
                                                {fm(Math.max(0, balance), fin.currency)} outstanding
                                            </p>
                                        )}
                                    </div>

                                    {/* Financial Breakdown */}
                                    <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                                        {[
                                            { label: "Package", value: fm(fin.clientPrice, fin.currency), color: "text-slate-900 dark:text-white" },
                                            { label: "Received", value: fm(totalPaid, fin.currency), color: "text-emerald-600 dark:text-emerald-400" },
                                            { label: "Outstanding", value: fm(Math.max(0, balance), fin.currency), color: balance > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400" },
                                        ].map(({ label, value, color }) => (
                                            <div key={label} className="p-1.5 bg-slate-100/80 dark:bg-black/30 border border-slate-200 dark:border-white/5 rounded-lg min-w-0">
                                                <p className="text-[9px] text-slate-500 dark:text-zinc-500 uppercase tracking-wider font-bold truncate">{label}</p>
                                                <p className={cn("text-[11px] font-bold mt-0.5 truncate", color)}>{value}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-1.5 px-3.5 pb-3.5 pt-0">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="h-8 text-[11px] bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-900 dark:text-white border border-slate-200 dark:border-white/15 flex-1 transition-all font-semibold rounded-lg cursor-pointer"
                                        onClick={() => handleOpenInvoicePreview(fin)}
                                    >
                                        <Eye className="w-3.5 h-3.5 mr-1" />
                                        <span>Preview Invoice</span>
                                    </Button>

                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="h-8 text-[11px] bg-primary/15 hover:bg-primary text-primary hover:text-slate-900 dark:hover:text-white border border-primary/30 transition-all font-semibold rounded-lg cursor-pointer px-2.5"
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
                        <div className="col-span-full">
                            <CrmEmptyState
                                icon={<FileText className="w-8 h-8" />}
                                title="No invoices matched your search."
                                description="Try adjusting your search or add trips in The Lab."
                                compact
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Professional Invoice Preview Modal */}
            <Dialog open={showInvoiceModal} onOpenChange={setShowInvoiceModal}>
                <DialogContent className="bg-white dark:bg-[#0c0c0e]/98 backdrop-blur-2xl border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white w-[calc(100vw-1rem)] sm:w-full sm:max-w-[860px] max-h-[90vh] overflow-y-auto shadow-2xl p-0 rounded-xl">
                    {/* Modal Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-white/10 sticky top-0 bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-xl z-10">
                        <div className="min-w-0">
                            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                                <FileText className="w-4 h-4 text-primary shrink-0" />
                                Professional Invoice
                            </DialogTitle>
                            <DialogDescription className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 truncate">
                                {selectedInvoiceFin?.clientName} · {selectedInvoiceFin?.tripTitle}
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="w-8 h-8 rounded-lg bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 cursor-pointer transition-all"
                                onClick={handleRefreshInvoice}
                                title="Refresh Invoice"
                            >
                                <RefreshCw className={cn("w-3.5 h-3.5", isRefreshing && "animate-spin text-primary")} />
                            </Button>
                            <Button
                                className={CRM_UI.primaryCtaBtn}
                                onClick={handlePrintInvoice}
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print / Save as PDF
                            </Button>
                        </div>
                    </div>

                    {/* Invoice Preview */}
                    <div className="p-2.5 sm:p-5">
                        {/* Paper shadow wrapper */}
                        <div
                            className="overflow-x-auto rounded"
                            style={{
                                boxShadow: "0 20px 60px rgba(0,0,0,0.15), 0 4px 16px rgba(0,0,0,0.1)",
                            }}
                        >
                            <div className="min-w-[660px]">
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
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
