import type { AppIconComponent } from "@/components/icons";
import {
    Archive,
    BarChart3,
    Calendar,
    Compass,
    CreditCard,
    DollarSign,
    FileText,
    LayoutDashboard,
    Receipt,
    Ticket,
    TrendingUp,
    Users,
} from "@/components/icons";
import type { PaymentMilestone } from "@/types/financial";

export type CrmTabId =
    | "dashboard"
    | "clients"
    | "trips"
    | "itineraries"
    | "bookings"
    | "timeline"
    | "finance"
    | "archive";

export interface CrmTabConfig {
    id: CrmTabId;
    label: string;
    shortLabel: string;
    subtitle: string;
    icon: AppIconComponent;
    hasPrimarySearchToolbar?: boolean;
    primaryCtaAction: "client" | "booking";
    primaryCtaLabel: string;
}

/** Single source of truth for CRM tabs used by sidebar, mobile bar, and header. */
export const CRM_TABS: readonly CrmTabConfig[] = [
    {
        id: "dashboard",
        label: "Dashboard",
        shortLabel: "Dash",
        subtitle: "Overview of workspace metrics and active pipeline",
        icon: LayoutDashboard,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "clients",
        label: "Clients",
        shortLabel: "Clients",
        subtitle: "Manage client profiles, contact records, and trips",
        icon: Users,
        hasPrimarySearchToolbar: true,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "trips",
        label: "Trips",
        shortLabel: "Trips",
        subtitle: "Track active itinerary stages and deadlines",
        icon: TrendingUp,
        hasPrimarySearchToolbar: true,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "itineraries",
        label: "Itineraries",
        shortLabel: "Itin.",
        subtitle: "Search, preview, and edit itineraries created in The Lab",
        icon: Compass,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "bookings",
        label: "Bookings",
        shortLabel: "Book",
        subtitle: "Manage standalone flights, hotels, and transfers",
        icon: Ticket,
        primaryCtaAction: "booking",
        primaryCtaLabel: "New Booking",
    },
    {
        id: "timeline",
        label: "Timeline",
        shortLabel: "Timeline",
        subtitle: "Review day-by-day trip schedules and PDF themes",
        icon: Calendar,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "finance",
        label: "Finances",
        shortLabel: "Finance",
        subtitle: "Monitor collections, vendor expenses, invoices, and P&L",
        icon: DollarSign,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
    {
        id: "archive",
        label: "Archive",
        shortLabel: "Archive",
        subtitle: "Completed trips and historical client records",
        icon: Archive,
        hasPrimarySearchToolbar: true,
        primaryCtaAction: "client",
        primaryCtaLabel: "Add Client",
    },
] as const;

export function getCrmTabConfig(tabId: string): CrmTabConfig {
    return (
        CRM_TABS.find((tab) => tab.id === tabId) ?? {
            id: "dashboard",
            label: tabId.charAt(0).toUpperCase() + tabId.slice(1).replace("-", " "),
            shortLabel: tabId,
            subtitle: "Manage travel operations efficiency",
            icon: LayoutDashboard,
            primaryCtaAction: "client",
            primaryCtaLabel: "Add Client",
        }
    );
}

export type FinanceTabId = "payments" | "expenses" | "invoices" | "reports";

export interface FinanceTabConfig {
    key: FinanceTabId;
    label: string;
    icon: AppIconComponent;
}

export const CRM_FINANCE_TABS: readonly FinanceTabConfig[] = [
    { key: "payments", label: "Payments", icon: CreditCard },
    { key: "expenses", label: "Vendor Expenses", icon: Receipt },
    { key: "invoices", label: "Invoices", icon: FileText },
    { key: "reports", label: "P&L Reports", icon: BarChart3 },
] as const;

/** Default milestone schedule when none is configured in The Lab. */
export const DEFAULT_PAYMENT_MILESTONES: readonly PaymentMilestone[] = [
    { label: "Advance Deposit", percentage: 30, daysBeforeTrip: 30 },
    { label: "Final Balance", percentage: 70, daysBeforeTrip: 10 },
] as const;

/** Shared pagination constants for every CRM table and list view. */
export const CRM_PAGINATION_CONFIG = {
    defaultPageSize: 15,
    maxVisiblePages: 5,
} as const;

/** Shared balanced UI token map across all CRM views (aligned with The Lab). */
export const CRM_UI = {
    pageTitle:
        "text-xl sm:text-[22px] font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5 min-w-0",
    pageSubtitle:
        "text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5 font-medium truncate",
    primaryCtaBtn:
        "h-9 px-3.5 aurora-gradient text-slate-900 dark:text-white border-none rounded-lg text-[13px] font-bold transition-all hover:brightness-110 active:scale-[0.98] inline-flex items-center gap-1.5 shrink-0 cursor-pointer",
    surfaceCard:
        "bg-white/65 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl shadow-sm dark:shadow-lg",
    surfaceInteractive:
        "bg-white/65 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl shadow-sm dark:shadow-lg hover:border-primary/40 transition-all cursor-pointer group",
    toolbarCard:
        "bg-white/75 dark:bg-white/[0.035] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl p-2.5 shadow-sm dark:shadow-lg relative overflow-hidden",
    controlHeight: "h-9",
    controlIconBtn: "h-9 w-9 p-0 rounded-lg",
    controlBtn: "h-9 px-3 text-[13px] font-semibold rounded-lg",
    controlInput:
        "h-9 pl-9 pr-8 rounded-lg text-[13px] text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-zinc-500 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary/20",
    tableCard:
        "bg-white/65 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] shadow-sm dark:shadow-lg rounded-2xl overflow-hidden",
    tableHeadRow:
        "border-b border-slate-200/90 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-600 dark:text-zinc-400 font-semibold bg-slate-100/70 dark:bg-white/[0.02]",
    tableHeadCell: "px-3.5 py-2.5 font-semibold whitespace-nowrap",
    tableRow:
        "border-b border-slate-200/70 dark:border-white/5 hover:bg-slate-100/80 dark:hover:bg-white/5 transition-colors cursor-pointer group",
    tableCell: "px-3.5 py-2.5 text-[13px] align-middle",
    sectionTitle:
        "text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200 flex items-center gap-1.5",
    compactBadge: "text-[11px] font-semibold px-2 py-0 rounded-full leading-5",
    sheetSection:
        "p-3.5 sm:p-4 bg-white/65 dark:bg-white/[0.03] backdrop-blur-xl border border-slate-200/90 dark:border-white/[0.08] rounded-2xl space-y-3 shadow-sm",
    iconPlaque: "rounded-lg bg-primary/10 flex items-center justify-center shrink-0",
} as const;
