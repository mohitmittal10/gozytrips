"use client";

import React, { useState } from "react";
import { cn } from "@/lib/utils";
import { useFinancials } from "@/hooks/use-financials";
import { PaymentsTab } from "@/components/financial/PaymentsTab";
import { ExpensesTab } from "@/components/financial/ExpensesTab";
import { InvoicesTab } from "@/components/financial/InvoicesTab";
import { ReportsTab } from "@/components/financial/ReportsTab";
import { CheckCircle2, CreditCard, DollarSign, TrendingUp } from "@/components/icons";
import {
    CRM_FINANCE_TABS,
    CRM_UI,
    type FinanceTabId,
} from "@/app/(site)/crm/config/crm-ui";
import { CrmKpiCard } from "@/app/(site)/crm/components/CrmPrimitives";

interface EnrichedClient {
    id: string;
    name: string;
    email: string | null;
    latestTripId?: string;
    latestBudget: string;
    latestRawBudget: number;
    latestDestination: string;
    allTrips: any[];
}

interface FinancialTrackerProps {
    enrichedClients: EnrichedClient[];
    userEmail: string;
    userName: string;
    onOpenFinances?: (tripId: string) => void;
}

export default function FinancialTracker({
    enrichedClients,
    userEmail,
    userName,
}: FinancialTrackerProps) {
    const [activeFinTab, setActiveFinTab] = useState<FinanceTabId>("payments");

    const fin = useFinancials(enrichedClients, userEmail, userName);
    const realizationPct =
        fin.stats.totalRevenue > 0
            ? ((fin.stats.totalPaid / fin.stats.totalRevenue) * 100).toFixed(0)
            : "0";

    const kpis = [
        {
            label: "Total Gross Revenue",
            value: fin.fm(fin.stats.totalRevenue),
            subtext: `${fin.financials.length} booked trips tracked`,
            icon: DollarSign,
        },
        {
            label: "Collected Cash",
            value: fin.fm(fin.stats.totalPaid),
            subtext: `${realizationPct}% realization`,
            icon: CheckCircle2,
        },
        {
            label: "Outstanding Due",
            value: fin.fm(fin.stats.totalPending),
            subtext: "Pending client collections",
            icon: CreditCard,
        },
        {
            label: "Net Profit Margin",
            value: `${fin.stats.profitMargin.toFixed(1)}%`,
            subtext: `${fin.fm(fin.stats.netProfit)} net profit`,
            icon: TrendingUp,
        },
    ];

    return (
        <div className="space-y-3.5 sm:space-y-4">
            {/* Compact Stat Cards Row */}
            <div className="crm-metrics-grid">
                {kpis.map((card) => (
                    <CrmKpiCard
                        key={card.label}
                        title={card.label}
                        value={card.value}
                        subtext={card.subtext}
                        icon={card.icon}
                        iconBg="bg-slate-100 dark:bg-white/5"
                        iconColor="text-slate-900 dark:text-white"
                    />
                ))}
            </div>

            {/* Compact Tab Navigation */}
            <div className={cn(CRM_UI.surfaceCard, "flex gap-1 p-1 overflow-x-auto no-scrollbar")}>
                {CRM_FINANCE_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeFinTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveFinTab(tab.key)}
                            className={cn(
                                "flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 px-3 rounded-lg transition-all whitespace-nowrap flex-1 shrink-0 border cursor-pointer",
                                isActive
                                    ? "bg-primary/10 dark:bg-primary/20 text-slate-900 dark:text-white border-primary/20 dark:border-primary/40 font-bold"
                                    : "border-transparent text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                            )}
                        >
                            <Icon
                                className={cn(
                                    "w-3.5 h-3.5 shrink-0",
                                    isActive ? "text-primary" : "text-slate-600 dark:text-zinc-400"
                                )}
                            />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* Active Tab Content */}
            {activeFinTab === "payments" && (
                <PaymentsTab
                    financials={fin.financials}
                    paymentMethods={fin.paymentMethods}
                    paymentTypes={fin.paymentTypes}
                    cs={fin.cs}
                    fm={fin.fm}
                    selectedTripFin={fin.selectedTripFin}
                    setSelectedTripFin={fin.setSelectedTripFin}
                    showAddPayment={fin.showAddPayment}
                    setShowAddPayment={fin.setShowAddPayment}
                    addPayment={fin.addPayment}
                    deletePayment={fin.deletePayment}
                />
            )}

            {activeFinTab === "expenses" && (
                <ExpensesTab
                    financials={fin.financials}
                    expenseCategories={fin.expenseCategories}
                    totalExpenses={fin.stats.totalExpenses}
                    cs={fin.cs}
                    fm={fin.fm}
                    selectedTripFin={fin.selectedTripFin}
                    setSelectedTripFin={fin.setSelectedTripFin}
                    showAddExpense={fin.showAddExpense}
                    setShowAddExpense={fin.setShowAddExpense}
                    addExpense={fin.addExpense}
                    addExpensesBatch={fin.addExpensesBatch}
                    deleteExpense={fin.deleteExpense}
                />
            )}

            {activeFinTab === "invoices" && (
                <InvoicesTab
                    financials={fin.financials}
                    cs={fin.cs}
                    fm={fin.fm}
                    onRefresh={fin.fetchFinancials}
                />
            )}

            {activeFinTab === "reports" && (
                <ReportsTab
                    financials={fin.financials}
                    stats={fin.stats}
                    monthlyData={fin.monthlyData}
                    cs={fin.cs}
                    fm={fin.fm}
                />
            )}
        </div>
    );
}
