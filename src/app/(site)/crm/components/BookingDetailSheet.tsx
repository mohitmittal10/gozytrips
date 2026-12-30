"use client";

import React, { useState, useCallback } from "react";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Plane,
    Car,
    Bus,
    Hotel,
    FileText,
    DollarSign,
    Clock,
    Info,
    Users,
    Trash2,
    Calendar,
    Receipt,
    ExternalLink,
    Copy,
    Check,
    LoaderCircle,
    User,
    Mail,
    PhoneCall,
    Percent,
    AlertCircle,
    ChevronRight,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { getCurrencySymbol, formatMoney } from "@/lib/utils/currency";
import { DEFAULT_CURRENCY } from "@/types/pricing";
import { useAuth } from "@/contexts/auth-context";
import { useToast } from "@/hooks/use-toast";
import { getStatusBadgeClasses, CRM_AVATAR_CLASS } from "../utils/crm-colors";
import { CRM_UI } from "../config/crm-ui";

interface Client {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
}

interface BookingDetailSheetProps {
    booking: any | null;
    onClose: () => void;
    onDelete: (id: string) => void;
    deleting: string | null;
    client?: Client | null;
}

export const BookingDetailSheet = ({
    booking,
    onClose,
    onDelete,
    deleting,
    client,
}: BookingDetailSheetProps) => {
    const { agencySettings } = useAuth();
    const { toast } = useToast();

    const [isGenerating, setIsGenerating] = useState(false);
    const [invoiceUrl, setInvoiceUrl] = useState<string | null>(
        // Pre-populate if already generated
        booking?.share_token && booking?.share_enabled
            ? `${typeof window !== "undefined" ? window.location.origin : ""}/invoice/booking/${booking.share_token}`
            : null
    );
    const [copied, setCopied] = useState(false);

    const getIcon = (type: string) => {
        switch (type) {
            case "flight": return <Plane className="w-4 h-4 text-blue-400" />;
            case "cab": return <Car className="w-4 h-4 text-yellow-400" />;
            case "bus": return <Bus className="w-4 h-4 text-green-400" />;
            case "train": return <Bus className="w-4 h-4 text-orange-400" />;
            case "hotel": return <Hotel className="w-4 h-4 text-purple-400" />;
            default: return <FileText className="w-4 h-4 text-slate-600 dark:text-gray-400" />;
        }
    };

    const getStatusClasses = (status: string) => {
        return getStatusBadgeClasses(status);
    };

    const formatDate = (dateStr: string) => {
        if (!dateStr) return "—";
        return new Date(dateStr).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const currencySymbol = getCurrencySymbol(booking?.currency || agencySettings?.default_currency || DEFAULT_CURRENCY);
    const netCost = Number(booking?.net_cost) || 0;
    const markup = Number(booking?.markup_percentage) || 0;
    const grossCost = netCost * (1 + markup / 100);

    const handleGenerateInvoice = useCallback(async () => {
        if (!booking?.id) return;
        setIsGenerating(true);
        try {
            const res = await fetch("/api/bookings/generate-invoice-link", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: booking.id }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Failed to generate invoice");
            }

            const fullUrl = `${window.location.origin}/invoice/booking/${data.share_token}`;
            setInvoiceUrl(fullUrl);

            toast({
                title: data.already_existed ? "Invoice Already Exists" : "Invoice Generated!",
                description: data.already_existed
                    ? "An invoice link for this booking already exists."
                    : "Your invoice has been created with a secure shareable link.",
            });
        } catch (err: any) {
            console.error("Invoice generation error:", err);
            toast({
                title: "Failed to Generate Invoice",
                description: err.message || "Something went wrong. Please try again.",
                variant: "destructive",
            });
        } finally {
            setIsGenerating(false);
        }
    }, [booking?.id, toast]);

    const handleCopyLink = useCallback(async () => {
        if (!invoiceUrl) return;
        try {
            await navigator.clipboard.writeText(invoiceUrl);
            setCopied(true);
            toast({
                title: "Link Copied!",
                description: "The invoice URL has been copied to your clipboard.",
            });
            setTimeout(() => setCopied(false), 2500);
        } catch {
            toast({
                title: "Copy Failed",
                description: "Could not copy to clipboard. Please copy the link manually.",
                variant: "destructive",
            });
        }
    }, [invoiceUrl, toast]);

    // Sync invoice URL when booking prop changes (e.g. after switching bookings or refresh)
    React.useEffect(() => {
        if (booking?.share_token && booking?.share_enabled) {
            setInvoiceUrl(`${window.location.origin}/invoice/booking/${booking.share_token}`);
        } else {
            setInvoiceUrl(null);
        }
    }, [booking?.id, booking?.share_token, booking?.share_enabled]);

    return (
        <Sheet open={!!booking} onOpenChange={(open) => !open && onClose()}>
            <SheetContent className="bg-[#EFECE5]/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-l border-slate-300 dark:border-white/10 text-slate-900 dark:text-white w-full sm:max-w-md overflow-y-auto shadow-2xl p-4 sm:p-5">
                <SheetHeader className="mb-3.5 space-y-0.5">
                    <SheetTitle className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                        Booking Details
                    </SheetTitle>
                    <SheetDescription className="text-xs text-slate-600 dark:text-zinc-400">
                        Full details, invoice, and sharing options.
                    </SheetDescription>
                </SheetHeader>

                {booking && (
                    <div className="space-y-3">

                        {/* ── Header Info ── */}
                        <div className={CRM_UI.sheetSection}>
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 bg-slate-100 dark:bg-white/5 rounded-lg flex items-center justify-center shrink-0">
                                        {getIcon(booking.service_type)}
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">{booking.title}</h4>
                                        <p className="text-[10px] text-slate-600 dark:text-zinc-400 uppercase tracking-wider font-semibold">{booking.service_type}</p>
                                    </div>
                                </div>
                                <Badge variant="outline" className={cn("capitalize px-2 py-0 text-[10px] font-bold rounded-full shrink-0", getStatusClasses(booking.status))}>
                                    {booking.status || "Draft"}
                                </Badge>
                            </div>
                        </div>

                        {/* ── Client Details ── */}
                        <div className={CRM_UI.sheetSection}>
                            <h5 className={cn(CRM_UI.sectionTitle, "border-b border-slate-200 dark:border-white/5 pb-1.5")}>
                                <User className="w-3.5 h-3.5 text-primary" /> Client
                            </h5>
                            {client ? (
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <div className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[11px] shrink-0 font-bold", CRM_AVATAR_CLASS)}>
                                            {client.name.charAt(0).toUpperCase()}
                                        </div>
                                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{client.name}</p>
                                    </div>
                                    {client.email && (
                                        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
                                            <Mail className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-400 shrink-0" />
                                            <span className="truncate">{client.email}</span>
                                        </div>
                                    )}
                                    {client.phone && (
                                        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
                                            <PhoneCall className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-400 shrink-0" />
                                            <span className="truncate">{client.phone}</span>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="text-xs text-slate-600 dark:text-zinc-400 italic">No client assigned to this booking.</p>
                            )}
                        </div>

                        {/* ── Financials ── */}
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-3 bg-white/60 dark:bg-white/[0.03] border border-slate-300 dark:border-white/10 rounded-xl">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                    <DollarSign className="w-3.5 h-3.5 text-green-400" />
                                    <p className="text-[10px] text-slate-500 dark:text-gray-500 uppercase tracking-wider font-semibold">Net Cost</p>
                                </div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{formatMoney(netCost, booking?.currency || agencySettings?.default_currency || DEFAULT_CURRENCY)}</p>
                            </div>
                            <div className="p-3 bg-white/60 dark:bg-white/[0.03] border border-slate-300 dark:border-white/10 rounded-xl">
                                <div className="flex items-center gap-1.5 mb-0.5">
                                    <Percent className="w-3.5 h-3.5 text-blue-400" />
                                    <p className="text-[10px] text-slate-500 dark:text-gray-500 uppercase tracking-wider font-semibold">Markup</p>
                                </div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{markup}%</p>
                            </div>
                        </div>

                        <div className="p-3 bg-purple-500/5 border border-purple-500/20 rounded-xl">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-purple-700 dark:text-purple-300">Total Gross Amount</p>
                                <p className="text-base font-black text-slate-900 dark:text-white tabular-nums">{formatMoney(grossCost, booking?.currency || agencySettings?.default_currency || DEFAULT_CURRENCY)}</p>
                            </div>
                        </div>

                        {/* ── Technical Details ── */}
                        <div className={CRM_UI.sheetSection}>
                            <h5 className={cn(CRM_UI.sectionTitle, "border-b border-slate-200 dark:border-white/5 pb-1.5")}>Technical Details</h5>
                            <div className="grid grid-cols-1 gap-2">
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <Hotel className="w-3.5 h-3.5 text-gray-500 mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-[10px] text-slate-500 dark:text-gray-500 uppercase">Provider / Vendor</p>
                                        <p className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate">{booking.booking_details?.provider || "N/A"}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <Info className="w-3.5 h-3.5 text-gray-500 mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-[10px] text-slate-500 dark:text-gray-500 uppercase">PNR / Confirmation</p>
                                        <p className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate">{booking.booking_details?.pnr_or_confirmation || "N/A"}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <Users className="w-3.5 h-3.5 text-gray-500 mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-[10px] text-slate-500 dark:text-gray-500 uppercase">Passengers / Pax</p>
                                        <p className="text-xs font-medium text-slate-800 dark:text-zinc-200">{booking.booking_details?.passengers || 1} Person(s)</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* ── Notes ── */}
                        {booking.booking_details?.notes && (
                            <div className={CRM_UI.sheetSection}>
                                <h5 className={cn(CRM_UI.sectionTitle, "border-b border-slate-200 dark:border-white/5 pb-1.5")}>Notes</h5>
                                <p className="text-xs text-slate-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">{booking.booking_details.notes}</p>
                            </div>
                        )}

                        {/* ── Invoice Section ── */}
                        <div className={CRM_UI.sheetSection}>
                            <h5 className={cn(CRM_UI.sectionTitle, "border-b border-slate-200 dark:border-white/5 pb-1.5")}>
                                <Receipt className="w-3.5 h-3.5" /> Invoice
                            </h5>

                            {invoiceUrl ? (
                                <>
                                    {/* Invoice URL Display */}
                                    <div className="flex items-center gap-2 bg-slate-100 dark:bg-black/30 border border-slate-300 dark:border-white/10 rounded-lg p-2">
                                        <p className="text-[11px] text-slate-600 dark:text-gray-400 truncate flex-1 font-mono">{invoiceUrl}</p>
                                    </div>

                                    {/* Invoice Actions */}
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            asChild
                                            variant="outline"
                                            size="sm"
                                            className="border-purple-500/30 bg-purple-500/5 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 h-8 text-xs rounded-lg cursor-pointer"
                                        >
                                            <a href={invoiceUrl} target="_blank" rel="noopener noreferrer">
                                                <ExternalLink className="w-3.5 h-3.5 mr-1" />
                                                View Invoice
                                            </a>
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className={cn(
                                                "border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10 h-8 text-xs rounded-lg transition-all cursor-pointer",
                                                copied && "border-green-500/30 bg-green-500/5 text-green-600 dark:text-green-400"
                                            )}
                                            onClick={handleCopyLink}
                                        >
                                            {copied ? (
                                                <><Check className="w-3.5 h-3.5 mr-1" /> Copied!</>
                                            ) : (
                                                <><Copy className="w-3.5 h-3.5 mr-1" /> Copy Link</>
                                            )}
                                        </Button>
                                    </div>

                                    <p className="text-[10px] text-slate-500 dark:text-gray-500 flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3 shrink-0" />
                                        This link is accessible to you and the assigned client.
                                    </p>

                                    {/* Regenerate option */}
                                    <button
                                        onClick={handleGenerateInvoice}
                                        disabled={isGenerating}
                                        className="text-[11px] text-slate-500 dark:text-gray-500 hover:text-purple-600 dark:hover:text-purple-400 transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                        <ChevronRight className="w-3 h-3" />
                                        {isGenerating ? "Regenerating..." : "Regenerate Invoice Link"}
                                    </button>
                                </>
                            ) : (
                                <>
                                    <p className="text-[11px] text-slate-500 dark:text-gray-500">Generate a secure invoice link to share with your client.</p>
                                    <Button
                                        className="w-full bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 border border-slate-300 dark:border-zinc-700/80 text-xs font-semibold h-8 rounded-lg cursor-pointer"
                                        onClick={handleGenerateInvoice}
                                        disabled={isGenerating}
                                    >
                                        {isGenerating ? (
                                            <><LoaderCircle className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Generating...</>
                                        ) : (
                                            <><Receipt className="w-3.5 h-3.5 mr-1.5" /> Generate Invoice</>
                                        )}
                                    </Button>
                                </>
                            )}
                        </div>

                        {/* ── Metadata ── */}
                        <div className="px-1 flex flex-col gap-1">
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-gray-500">
                                <Clock className="w-3 h-3" />
                                <span>Created: {formatDate(booking.created_at)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-gray-500">
                                <Calendar className="w-3 h-3" />
                                <span>Last Updated: {formatDate(booking.updated_at)}</span>
                            </div>
                        </div>

                        {/* ── Danger Zone ── */}
                        <div className="pt-2.5 flex gap-2 border-t border-slate-200 dark:border-white/5">
                            <Button
                                variant="destructive"
                                className="flex-1 h-8 text-xs rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 dark:text-red-400 border border-red-500/20 cursor-pointer"
                                onClick={() => onDelete(booking.id)}
                                disabled={deleting === booking.id}
                            >
                                {deleting === booking.id ? (
                                    <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <><Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete Booking</>
                                )}
                            </Button>
                            <Button
                                variant="outline"
                                className="flex-1 h-8 text-xs rounded-lg border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 cursor-pointer"
                                onClick={onClose}
                            >
                                Close
                            </Button>
                        </div>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
};

