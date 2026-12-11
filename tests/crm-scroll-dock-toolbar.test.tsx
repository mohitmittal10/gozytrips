import React from "react";
(globalThis as any).React = React;
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/contexts/auth-context", () => ({
    useAuth: () => ({
        user: { id: "user-1", email: "agent@example.com" },
        userProfile: { full_name: "Test Agent" },
        agencySettings: { brand_name: "GozyTrips", default_currency: "INR" },
        userPreferences: null,
        updatePreferences: vi.fn(),
    }),
}));

vi.mock("@/lib/supabase/client", () => ({
    createClient: () => ({
        from: () => ({
            select: () => ({
                eq: () => ({
                    order: () => Promise.resolve({ data: [], error: null }),
                }),
            }),
        }),
    }),
}));

vi.mock("next/link", () => ({
    default: ({ href, children, ...props }: any) =>
        React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/components/ui/dialog", () => ({
    Dialog: ({ children }: any) => React.createElement("div", null, children),
    DialogContent: ({ children }: any) => React.createElement("div", null, children),
    DialogHeader: ({ children }: any) => React.createElement("div", null, children),
    DialogTitle: ({ children }: any) => React.createElement("div", null, children),
    DialogDescription: ({ children }: any) => React.createElement("div", null, children),
    DialogFooter: ({ children }: any) => React.createElement("div", null, children),
}));

vi.mock("@/components/ui/select", () => ({
    Select: ({ children }: any) => React.createElement("div", null, children),
    SelectTrigger: ({ children, ...props }: any) =>
        React.createElement("button", { type: "button", ...props }, children),
    SelectValue: ({ placeholder }: any) =>
        React.createElement("span", null, placeholder || ""),
    SelectContent: ({ children }: any) => React.createElement("div", null, children),
    SelectItem: ({ value, children }: any) =>
        React.createElement("div", { "data-value": value }, children),
}));

vi.mock("@/components/ui/dropdown-menu", () => ({
    DropdownMenu: ({ children }: any) => React.createElement("div", null, children),
    DropdownMenuTrigger: ({ children }: any) => React.createElement("div", null, children),
    DropdownMenuContent: ({ children }: any) => React.createElement("div", null, children),
    DropdownMenuLabel: ({ children }: any) => React.createElement("div", null, children),
}));

vi.mock("@/hooks/use-toast", () => ({
    useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/ui/sheet", () => ({
    Sheet: ({ open, children }: any) => (open ? React.createElement("div", null, children) : null),
    SheetContent: ({ children, className }: any) => React.createElement("div", { className }, children),
    SheetHeader: ({ children }: any) => React.createElement("div", null, children),
    SheetTitle: ({ children }: any) => React.createElement("div", null, children),
    SheetDescription: ({ children }: any) => React.createElement("div", null, children),
}));

vi.mock("@/components/ui/popover", () => ({
    Popover: ({ children }: any) => React.createElement("div", null, children),
    PopoverTrigger: ({ children }: any) => React.createElement("div", null, children),
    PopoverContent: ({ children }: any) =>
        React.createElement("div", { "data-glass-popover": "true" }, children),
}));

import {
    FilterToggleButton,
    ScrollDockToolbar,
} from "@/components/crm/ScrollDockToolbar";
import { ArchiveView } from "@/app/(site)/crm/components/ArchiveView";
import { BookingDetailSheet } from "@/app/(site)/crm/components/BookingDetailSheet";
import { CrmDesktopSidebar } from "@/app/(site)/crm/components/CrmDesktopSidebar";
import { CrmEmptyState, CrmKpiCard, CrmPagination } from "@/app/(site)/crm/components/CrmPrimitives";
import { CrmSearchFilterBar } from "@/app/(site)/crm/components/CrmSearchFilterBar";
import { EditItineraryView } from "@/app/(site)/crm/components/EditItineraryView";
import {
    CRM_FINANCE_TABS,
    CRM_PAGINATION_CONFIG,
    CRM_TABS,
    CRM_UI,
    DEFAULT_PAYMENT_MILESTONES,
    getCrmTabConfig,
} from "@/app/(site)/crm/config/crm-ui";
import { TrendingUp, FileText } from "@/components/icons";
import { PaymentsTab } from "@/components/financial/PaymentsTab";
import { ExpensesTab } from "@/components/financial/ExpensesTab";
import { InvoicesTab } from "@/components/financial/InvoicesTab";
import { ReportsTab } from "@/components/financial/ReportsTab";
import {
    GlassDatePicker,
    parseCalendarDateString,
    formatCalendarDateString,
} from "@/components/ui/glass-date-picker";

const makeFiltersStub = (overrides: Record<string, any> = {}) =>
    ({
        searchQuery: "",
        setSearchQuery: vi.fn(),
        clientsActivityFilter: "all",
        setClientsActivityFilter: vi.fn(),
        clientsTagFilter: "all",
        setClientsTagFilter: vi.fn(),
        tripsPipelineFilter: "all",
        setTripsPipelineFilter: vi.fn(),
        dateFrom: "",
        setDateFrom: vi.fn(),
        dateTo: "",
        setDateTo: vi.fn(),
        budgetMin: "",
        setBudgetMin: vi.fn(),
        budgetMax: "",
        setBudgetMax: vi.fn(),
        savedPresets: [],
        setSavedPresets: vi.fn(),
        presetName: "",
        setPresetName: vi.fn(),
        showPresetSave: false,
        setShowPresetSave: vi.fn(),
        sortColumn: "name",
        setSortColumn: vi.fn(),
        sortDirection: "asc",
        setSortDirection: vi.fn(),
        currentPage: 1,
        setCurrentPage: vi.fn(),
        PAGE_SIZE: 15,
        selectedIds: new Set<string>(),
        setSelectedIds: vi.fn(),
        visibleColumns: {
            status: true,
            destination: true,
            budget: true,
            lastUpdated: true,
        },
        setVisibleColumns: vi.fn(),
        tripsViewMode: "table",
        setTripsViewMode: vi.fn(),
        activityFilter: "all",
        setActivityFilter: vi.fn(),
        lastViewedActivity: 0,
        setLastViewedActivity: vi.fn(),
        deadlineRange: 7,
        setDeadlineRange: vi.fn(),
        hasActiveFilters: false,
        handleSort: vi.fn(),
        toggleColumn: vi.fn(),
        toggleSelectAll: vi.fn(),
        toggleSelectOne: vi.fn(),
        savePreset: vi.fn(),
        deletePreset: vi.fn(),
        clearAllFilters: vi.fn(),
        ...overrides,
    }) as any;

const sampleFinancial = {
    id: "fin-1",
    tripId: "trip-1",
    itineraryId: "itin-1",
    clientName: "Aarav Sharma",
    clientEmail: "aarav@example.com",
    tripTitle: "Bali Escape",
    destination: "Bali",
    startDate: "2026-12-20",
    endDate: "2026-12-26",
    status: "booked",
    clientPrice: 120000,
    currency: "INR",
    payments: [],
    expenses: [],
    milestones: [],
    lineItems: [],
} as any;

describe("CRM ScrollDockToolbar & Hide/Expand filter controls", () => {
    it("renders icon-only FilterToggleButton with StitchIcon and active badge when collapsed", () => {
        const expandedHtml = renderToStaticMarkup(
            <FilterToggleButton expanded onToggle={() => {}} activeCount={3} />
        );
        expect(expandedHtml).toContain("<svg");
        expect(expandedHtml).toContain('aria-expanded="true"');
        expect(expandedHtml).toContain('aria-label="Hide Filters"');
        expect(expandedHtml).not.toContain("Hide Filters<");
        expect(expandedHtml).not.toContain(">3<");

        const collapsedHtml = renderToStaticMarkup(
            <FilterToggleButton expanded={false} onToggle={() => {}} activeCount={3} />
        );
        expect(collapsedHtml).toContain("<svg");
        expect(collapsedHtml).toContain('aria-expanded="false"');
        expect(collapsedHtml).toContain('aria-label="Expand Filters"');
        expect(collapsedHtml).toContain(">3<");
    });

    it("renders CrmSearchFilterBar without tags filter or button text labels, using icon-only StitchIcons", () => {
        const inputRef = React.createRef<HTMLInputElement>();
        const expandedHtml = renderToStaticMarkup(
            <CrmSearchFilterBar
                mode="inline"
                isDocked={false}
                inputRef={inputRef}
                tabFocusable
                filtersExpanded
                toggleFilters={() => {}}
                activeFilterCount={1}
                activeTab="clients"
                filters={makeFiltersStub({
                    clientsActivityFilter: "has_trips",
                    hasActiveFilters: true,
                })}
                itineraryStatuses={[]}
                isRefreshing={false}
                clientsLoading={false}
                onRefresh={() => {}}
                onSavePreset={async () => {}}
                onApplyPreset={() => {}}
            />
        );

        expect(expandedHtml).toContain("Search clients by name, email, phone...");
        expect(expandedHtml).not.toContain("Advanced Filters");
        expect(expandedHtml).not.toContain(">Tags<");
        expect(expandedHtml).not.toContain(">Refresh<");
        expect(expandedHtml).not.toContain(">Presets<");
        expect(expandedHtml).not.toContain(">Clear<");
        expect(expandedHtml).toContain('aria-label="Hide Filters"');
        expect(expandedHtml).toContain('aria-label="Saved Filter Presets"');
        expect(expandedHtml).toContain('aria-label="Clear all filters"');

        const collapsedDockedHtml = renderToStaticMarkup(
            <CrmSearchFilterBar
                mode="docked"
                isDocked
                inputRef={inputRef}
                tabFocusable
                filtersExpanded={false}
                toggleFilters={() => {}}
                activeFilterCount={2}
                activeTab="trips"
                filters={makeFiltersStub()}
                itineraryStatuses={[]}
                isRefreshing={false}
                clientsLoading={false}
                onRefresh={() => {}}
                onSavePreset={async () => {}}
                onApplyPreset={() => {}}
            />
        );

        expect(collapsedDockedHtml).toContain("Search trips, destinations, notes...");
        expect(collapsedDockedHtml).toContain('aria-label="Expand Filters"');
        expect(collapsedDockedHtml).toContain(">2<");
        expect(collapsedDockedHtml).not.toContain('placeholder="Min"');
    });

    it("wraps PaymentsTab with Hide/Expand filter controls while Expenses, Invoices, and Reports have search without filter toggle", () => {
        const paymentsHtml = renderToStaticMarkup(
            <PaymentsTab
                financials={[sampleFinancial]}
                paymentMethods={[{ value: "bank_transfer", label: "Bank Transfer" }]}
                paymentTypes={[{ value: "advance", label: "Advance" }]}
                cs={() => "₹"}
                fm={(v) => `₹${v}`}
                selectedTripFin={null}
                setSelectedTripFin={() => {}}
                showAddPayment={false}
                setShowAddPayment={() => {}}
                addPayment={async () => {}}
                deletePayment={async () => {}}
            />
        );
        expect(paymentsHtml).toContain("Search by client, trip title, or destination...");
        expect(paymentsHtml).toContain("All Trips");
        expect(paymentsHtml).toContain('aria-label="Hide Filters"');

        const expensesHtml = renderToStaticMarkup(
            <ExpensesTab
                financials={[sampleFinancial]}
                expenseCategories={[{ value: "hotel", label: "Hotel" }]}
                totalExpenses={0}
                cs={() => "₹"}
                fm={(v) => `₹${v}`}
                selectedTripFin={null}
                setSelectedTripFin={() => {}}
                showAddExpense={false}
                setShowAddExpense={() => {}}
                addExpense={async () => {}}
                deleteExpense={async () => {}}
            />
        );
        expect(expensesHtml).toContain("Search by client, trip, or vendor...");
        expect(expensesHtml).not.toContain('aria-label="Hide Filters"');
        expect(expensesHtml).not.toContain('aria-label="Expand Filters"');

        const invoicesHtml = renderToStaticMarkup(
            <InvoicesTab
                financials={[sampleFinancial]}
                cs={() => "₹"}
                fm={(v) => `₹${v}`}
            />
        );
        expect(invoicesHtml).toContain("Search invoices by client, email, or trip...");
        expect(invoicesHtml).not.toContain('aria-label="Hide Filters"');

        const reportsHtml = renderToStaticMarkup(
            <ReportsTab
                financials={[sampleFinancial]}
                stats={{
                    totalRevenue: 120000,
                    totalExpenses: 50000,
                    totalPaid: 60000,
                    totalPending: 60000,
                    totalCommission: 0,
                    profitMargin: 58.3,
                    netProfit: 70000,
                }}
                monthlyData={[{ month: "Dec", revenue: 120000, expenses: 50000, payments: 60000 }]}
                cs={() => "₹"}
                fm={(v) => `₹${v}`}
            />
        );
        expect(reportsHtml).toContain("Filter trips...");
        expect(reportsHtml).not.toContain('aria-label="Hide Filters"');

        const itinerariesHtml = renderToStaticMarkup(
            <EditItineraryView
                itineraryStatuses={[{ value: "draft", label: "Draft" }]}
                setSelectedTripForModal={() => {}}
                setShowModal={() => {}}
                handleDuplicateTrip={() => {}}
                handleDeleteTrip={() => {}}
                deleting={null}
            />
        );
        expect(itinerariesHtml).toContain("Search by title, destination, client");
        expect(itinerariesHtml).toContain('aria-label="Hide Filters"');
        expect(itinerariesHtml).toContain('aria-label="New Itinerary"');
        expect(itinerariesHtml).not.toContain(">New<");
    });

    it("renders ScrollDockToolbar inline slot cleanly during SSR", () => {
        const html = renderToStaticMarkup(
            <ScrollDockToolbar dockId="test-dock" hasFilters activeFilterCount={1}>
                {({ filtersExpanded, toggleFilters, activeFilterCount }) => (
                    <div>
                        <input placeholder="Search test" />
                        <FilterToggleButton
                            expanded={filtersExpanded}
                            onToggle={toggleFilters}
                            activeCount={activeFilterCount}
                        />
                    </div>
                )}
            </ScrollDockToolbar>
        );
        expect(html).toContain("Search test");
        expect(html).toContain('aria-label="Hide Filters"');
    });

    it("keeps ArchiveView completed trip cards free of hover background overrides", () => {
        const html = renderToStaticMarkup(
            <ArchiveView
                archivedClients={[
                    {
                        id: "c-1",
                        name: "Priya Kapoor",
                        email: "priya@example.com",
                        latestDestination: "Bali",
                        latestContact: "10 Dec",
                    },
                ]}
                setSelectedClient={() => {}}
            />
        );
        expect(html).toContain("Priya Kapoor");
        expect(html).not.toContain("hover:bg-white/[0.06]");
    });

    it("uses GlassDatePicker and GlassCalendar instead of native type=date inputs", () => {
        const parsed = parseCalendarDateString("2026-12-10");
        expect(parsed?.getFullYear()).toBe(2026);
        expect(parsed?.getMonth()).toBe(11);
        expect(parsed?.getDate()).toBe(10);
        expect(formatCalendarDateString(parsed)).toBe("2026-12-10");

        const pickerHtml = renderToStaticMarkup(
            <GlassDatePicker
                value="2026-12-10"
                onChange={() => {}}
                clearable
                aria-label="Trip Date"
            />
        );
        expect(pickerHtml).toContain("Dec 10, 2026");
        expect(pickerHtml).toContain("<svg");
        expect(pickerHtml).not.toContain('type="date"');
        expect(pickerHtml).toContain("Clear date");
    });

    it("enforces central Material icons without lucide-react, type=date inputs, or icon button borders", () => {
        const toggleHtml = renderToStaticMarkup(
            <FilterToggleButton expanded={false} onToggle={() => {}} activeCount={2} />
        );
        const buttonOpenTag = toggleHtml.match(/^<button[^>]*>/)?.[0] ?? "";
        expect(buttonOpenTag).toBeTruthy();
        expect(buttonOpenTag).not.toMatch(/\bborder(?:-[\w/[\].-]+)?\b/);

        const inputRef = React.createRef<HTMLInputElement>();
        const expandedSearchHtml = renderToStaticMarkup(
            <CrmSearchFilterBar
                mode="inline"
                isDocked={false}
                inputRef={inputRef}
                tabFocusable
                filtersExpanded
                toggleFilters={() => {}}
                activeFilterCount={0}
                activeTab="trips"
                filters={makeFiltersStub()}
                itineraryStatuses={[]}
                isRefreshing={false}
                clientsLoading={false}
                onRefresh={() => {}}
                onSavePreset={async () => {}}
                onApplyPreset={() => {}}
            />
        );
        expect(expandedSearchHtml).not.toContain('type="date"');
        expect(expandedSearchHtml).toContain('aria-label="Filter from date"');
        expect(expandedSearchHtml).toContain('aria-label="Filter to date"');

        const srcRoot = path.resolve(process.cwd(), "src");
        const tsxFiles: string[] = [];
        const walk = (dir: string) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walk(full);
                else if (/\.(tsx?)$/.test(entry.name)) tsxFiles.push(full);
            }
        };
        walk(srcRoot);

        const lucideImporters = tsxFiles.filter((file) =>
            /from\s+["']lucide-react["']/.test(fs.readFileSync(file, "utf8"))
        );
        const dateInputs = tsxFiles.filter((file) =>
            /type\s*=\s*["']date["']/.test(fs.readFileSync(file, "utf8"))
        );
        const ligatureSpans = tsxFiles.filter((file) =>
            /material-symbols-outlined/.test(fs.readFileSync(file, "utf8"))
        );

        expect(lucideImporters).toEqual([]);
        expect(dateInputs).toEqual([]);
        expect(ligatureSpans).toEqual([]);
    });

    it("centralizes CRM config tokens, shared compact primitives, and responsive density variables", () => {
        expect(CRM_TABS.length).toBeGreaterThanOrEqual(8);
        expect(new Set(CRM_TABS.map((t) => t.id)).size).toBe(CRM_TABS.length);
        expect(CRM_FINANCE_TABS.map((t) => t.key)).toEqual([
            "payments",
            "expenses",
            "invoices",
            "reports",
        ]);
        expect(CRM_PAGINATION_CONFIG.defaultPageSize).toBe(15);
        expect(DEFAULT_PAYMENT_MILESTONES).toHaveLength(2);
        expect(CRM_UI.controlHeight).toBe("h-8");
        expect(getCrmTabConfig("itineraries").label).toBe("Itineraries");
        expect(getCrmTabConfig("unknown-tab").id).toBe("dashboard");

        const kpiHtml = renderToStaticMarkup(
            <CrmKpiCard
                title="Active Pipeline"
                value="₹1,20,000"
                subtext="3 active quotes"
                icon={TrendingUp}
                badge="+12%"
            />
        );
        expect(kpiHtml).toContain("Active Pipeline");
        expect(kpiHtml).toContain("₹1,20,000");
        expect(kpiHtml).toContain("+12%");
        expect(kpiHtml).toContain("p-3");

        const emptyHtml = renderToStaticMarkup(
            <CrmEmptyState
                icon={<FileText className="w-8 h-8" />}
                title="No bookings found"
                description="Create a booking to track it here."
            />
        );
        expect(emptyHtml).toContain("No bookings found");
        expect(emptyHtml).not.toContain(">payments<");

        expect(
            renderToStaticMarkup(
                <CrmPagination
                    currentPage={1}
                    totalPages={1}
                    totalItems={8}
                    onPageChange={() => {}}
                />
            )
        ).toBe("");

        const paginationHtml = renderToStaticMarkup(
            <CrmPagination
                currentPage={2}
                totalPages={4}
                totalItems={52}
                itemLabel="clients"
                onPageChange={() => {}}
            />
        );
        expect(paginationHtml).toContain("52");
        expect(paginationHtml).toContain("clients");

        const bookingSheetHtml = renderToStaticMarkup(
            <BookingDetailSheet
                booking={{
                    id: "b-1",
                    title: "Bali Flight",
                    service_type: "flight",
                    status: "confirmed",
                    net_cost: 45000,
                    markup_percentage: 10,
                    currency: "INR",
                    booking_details: { provider: "Air India" },
                }}
                onClose={() => {}}
                onDelete={() => {}}
                deleting={null}
            />
        );
        expect(bookingSheetHtml).toContain("Bali Flight");
        expect(bookingSheetHtml).not.toContain(
            "p-2 bg-slate-100 dark:bg-white/5 rounded-xl border border-slate-300 dark:border-white/10"
        );

        const cssPath = path.resolve(process.cwd(), "src/app/(site)/crm/crm-responsive.css");
        const cssSource = fs.readFileSync(cssPath, "utf8");
        expect(cssSource).toContain("--crm-cell-pad-x");
        expect(cssSource).toContain("--crm-card-pad");
        expect(cssSource).not.toContain("min-height: 36px;");

        const collapsedSidebarHtml = renderToStaticMarkup(
            <CrmDesktopSidebar
                activeTab="clients"
                setActiveTab={() => {}}
                isSidebarExpanded={false}
                setIsSidebarExpanded={() => {}}
                topOffset={77}
            />
        );
        expect(collapsedSidebarHtml).toContain("items-center fixed inset-x-0");
        expect(collapsedSidebarHtml).toContain("h-fit");
        expect(collapsedSidebarHtml).toContain("w-12");
        expect(collapsedSidebarHtml).not.toContain("100vh");
        expect(collapsedSidebarHtml).not.toContain("max-h-[860px]");
        expect(collapsedSidebarHtml).not.toContain("mt-auto");
        expect(collapsedSidebarHtml).toContain('aria-label="Clients"');
        expect(collapsedSidebarHtml).toContain('aria-label="Expand sidebar"');

        const expandedSidebarHtml = renderToStaticMarkup(
            <CrmDesktopSidebar
                activeTab="clients"
                setActiveTab={() => {}}
                isSidebarExpanded
                setIsSidebarExpanded={() => {}}
                topOffset={120}
            />
        );
        expect(expandedSidebarHtml).toContain("w-52");
        expect(expandedSidebarHtml).toContain("top:120px");
        expect(expandedSidebarHtml).toContain("Collapse");
    });
});
