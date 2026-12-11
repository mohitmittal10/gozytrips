import React, { useMemo } from "react";
import { getCurrencySymbol, formatCurrencyCompact } from "@/lib/utils/currency";
import { DEFAULT_CURRENCY } from "@/types/pricing";
import {
    Users,
    TrendingUp,
    CheckCircle2,
    UserPlus,
    Plane,
    DollarSign,
    CalendarDays,
    Activity,
    Clock,
    User,
    ArrowDown,
    LayoutDashboard,
    Target,
    Briefcase,
} from "@/components/icons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    BarChart as RechartsBarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    AreaChart,
    Area,
} from "recharts";
import { getStatusHex } from "../utils/crm-colors";
import {
    getNormalizedItineraryStatusOptions,
    normalizeItineraryStatus,
} from "@/services/itinerary";
import { CRM_UI } from "../config/crm-ui";
import { CrmKpiCard } from "./CrmPrimitives";

interface DashboardViewProps {
    clients: any[];
    clientsLoading: boolean;
    isComputing: boolean;
    enrichedClients: any[];
    itineraryStatuses: any[];
    activeTripsCount: number;
    bookingsCount: number;
    conversionRate: number;
    bookedCount: number;
    totalProposals: number;
    bookedRevenue: number;
    standaloneRevenue: number;
    newClientsThisMonth: number;
    repeatClientStats: { repeat: number; pct: number };
    avgBookedTripValue: number;
    blendedMarginPct: number | null;
    packageVsStandaloneMix: {
        packageRev: number;
        standaloneRev: number;
        packagePct: number;
        standalonePct: number;
    };
    departureCalendarStats: {
        thisMonth: number;
        nextMonth: number;
    };
    topDestinationsChart: any[];
    seasonalityChart: any[];
    durationBucketsChart: any[];
    durationMax: number;
    bookings: any[];
    revenueByMonth: any[];
    recentActivity: any[];
    unreadActivitiesCount: number;
    agencySettings?: any;
    handleOpenActivitySheet: () => void;
}

export const DashboardView = (props: DashboardViewProps) => {
    const {
        clients,
        clientsLoading,
        isComputing,
        enrichedClients = [],
        itineraryStatuses = [],
        activeTripsCount,
        bookingsCount,
        conversionRate,
        bookedCount,
        totalProposals,
        bookedRevenue,
        standaloneRevenue,
        newClientsThisMonth,
        repeatClientStats,
        avgBookedTripValue,
        blendedMarginPct,
        packageVsStandaloneMix,
        departureCalendarStats,
        seasonalityChart,
        revenueByMonth,
        recentActivity = [],
        unreadActivitiesCount = 0,
        agencySettings,
        handleOpenActivitySheet,
    } = props;

    // Pipeline funnel data using central status color schema
    const pipelineFunnel = useMemo(() => {
        const funnel: Record<string, { stage: string; count: number; color: string }> = {};

        getNormalizedItineraryStatusOptions(itineraryStatuses).forEach((opt) => {
            funnel[opt.value] = {
                stage: opt.label,
                count: 0,
                color: getStatusHex(opt.value),
            };
        });

        enrichedClients.forEach((c) => {
            if (!c.allTrips) return;
            c.allTrips.forEach((t: any) => {
                const s = normalizeItineraryStatus(t.status || "");
                if (funnel[s]) {
                    funnel[s].count++;
                }
            });
        });

        const total = Object.values(funnel).reduce((a, b) => a + b.count, 0) || 1;
        return Object.values(funnel).map((item) => ({
            ...item,
            pct: Math.round((item.count / total) * 100),
        }));
    }, [enrichedClients, itineraryStatuses]);

    const totalBookedRevenue = bookedRevenue + (standaloneRevenue || 0);
    const defaultCurrency = agencySettings?.default_currency || DEFAULT_CURRENCY;

    const formatCurrency = (val: number) => formatCurrencyCompact(val, defaultCurrency);

    const kpiCards = [
        {
            title: "Total Clients",
            value: clients.length,
            loading: clientsLoading,
            icon: Users,
            subtext: "Total workspace directory",
        },
        {
            title: "Active Trips",
            value: activeTripsCount,
            loading: isComputing,
            badge: `${bookingsCount} Bookings`,
            icon: Target,
            subtext: "In-progress itineraries",
        },
        {
            title: "Conversion Rate",
            value: `${conversionRate.toFixed(1)}%`,
            loading: isComputing,
            subtext: `${bookedCount}/${totalProposals} proposals`,
            icon: TrendingUp,
        },
        {
            title: "Booked Revenue",
            value: formatCurrency(totalBookedRevenue),
            loading: isComputing,
            subtext: "Incl. standalone bookings",
            icon: CheckCircle2,
        },
        {
            title: "New Clients (Mo)",
            value: newClientsThisMonth,
            loading: clientsLoading,
            subtext: "Added this calendar month",
            icon: UserPlus,
        },
        {
            title: "Repeat Clients",
            value: `${repeatClientStats.pct}%`,
            loading: isComputing,
            subtext: `${repeatClientStats.repeat} with 2+ trips`,
            icon: Briefcase,
        },
        {
            title: "Avg Package Trip",
            value: formatCurrency(avgBookedTripValue),
            loading: isComputing,
            subtext: "Confirmed package mean",
            icon: Plane,
        },
        {
            title: "Est. Markup %",
            value: blendedMarginPct == null ? "—" : `${blendedMarginPct}%`,
            loading: isComputing,
            subtext: "Blended portfolio margin",
            icon: DollarSign,
        },
    ];

    return (
        <div className="space-y-3.5 sm:space-y-4">
            {/* Compact Enterprise KPI Ribbon */}
            <div className="crm-metrics-grid">
                {kpiCards.map((card) => (
                    <CrmKpiCard
                        key={card.title}
                        title={card.title}
                        value={card.value}
                        subtext={card.subtext}
                        badge={card.badge}
                        loading={card.loading}
                        icon={card.icon}
                        iconBg="bg-slate-100 dark:bg-white/5"
                        iconColor="text-slate-900 dark:text-white"
                    />
                ))}
            </div>

            {/* Business Insights Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <Card className={`${CRM_UI.surfaceCard} lg:col-span-2`}>
                    <CardHeader className="px-3.5 py-2.5 pb-1.5">
                        <CardTitle className={CRM_UI.sectionTitle}>
                            <Activity className="w-3.5 h-3.5 text-primary" />
                            Revenue Pipeline
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-[210px] px-2 pb-2.5 pt-1">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={revenueByMonth || []}>
                                <defs>
                                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#ff5c33" stopOpacity={0.35} />
                                        <stop offset="95%" stopColor="#ff5c33" stopOpacity={0.02} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                                <XAxis
                                    dataKey="month"
                                    stroke="#64748b"
                                    fontSize={10}
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: "#64748b", fontSize: 10 }}
                                />
                                <YAxis
                                    stroke="#64748b"
                                    fontSize={10}
                                    axisLine={false}
                                    tickLine={false}
                                    width={44}
                                    tick={{ fill: "#64748b", fontSize: 10 }}
                                    tickFormatter={(val) => `${getCurrencySymbol(defaultCurrency)}${val / 1000}k`}
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: "#0c0c0e",
                                        border: "1px solid rgba(255,92,51,0.3)",
                                        borderRadius: "10px",
                                        color: "#fff",
                                        fontSize: "11px",
                                        padding: "6px 10px",
                                    }}
                                    itemStyle={{ color: "#ff5c33", fontWeight: 600 }}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="revenue"
                                    stroke="#ff5c33"
                                    strokeWidth={2}
                                    fillOpacity={1}
                                    fill="url(#colorRev)"
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                <Card className={CRM_UI.surfaceCard}>
                    <CardHeader className="px-3.5 py-2.5 pb-1.5">
                        <CardTitle className={CRM_UI.sectionTitle}>
                            <LayoutDashboard className="w-3.5 h-3.5 text-primary" />
                            Revenue Mix
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3.5 pb-3.5 pt-2 space-y-4">
                        <div className="space-y-1.5">
                            <div className="flex justify-between gap-2 text-xs">
                                <span className="text-slate-700 dark:text-zinc-300 font-semibold">Packages</span>
                                <span className="text-slate-900 dark:text-white font-bold tabular-nums truncate">
                                    {formatCurrency(packageVsStandaloneMix.packageRev)} ({packageVsStandaloneMix.packagePct}%)
                                </span>
                            </div>
                            <div className="h-1.5 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-primary"
                                    style={{ width: `${packageVsStandaloneMix.packagePct}%` }}
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex justify-between gap-2 text-xs">
                                <span className="text-slate-700 dark:text-zinc-300 font-semibold">Standalone</span>
                                <span className="text-slate-900 dark:text-white font-bold tabular-nums truncate">
                                    {formatCurrency(packageVsStandaloneMix.standaloneRev)} ({packageVsStandaloneMix.standalonePct}%)
                                </span>
                            </div>
                            <div className="h-1.5 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-zinc-500"
                                    style={{ width: `${packageVsStandaloneMix.standalonePct}%` }}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Pipeline Funnel + Upcoming Departures Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <Card className={`${CRM_UI.surfaceCard} lg:col-span-2`}>
                    <CardHeader className="px-3.5 py-2.5 pb-1.5">
                        <CardTitle className={CRM_UI.sectionTitle}>
                            <TrendingUp className="w-3.5 h-3.5 text-primary" />
                            Pipeline Funnel
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3.5 pb-3.5 pt-1 space-y-2.5">
                        {pipelineFunnel.map((stage, i) => (
                            <div key={stage.stage} className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
                                            {stage.stage}
                                        </span>
                                        <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-semibold tabular-nums">
                                            {stage.pct}%
                                        </span>
                                    </div>
                                    <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                                        {stage.count}
                                    </span>
                                </div>
                                <div className="h-1.5 bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                                    <div
                                        className="h-full rounded-full transition-all duration-500"
                                        style={{
                                            width: `${Math.max(stage.pct, stage.count > 0 ? 4 : 0)}%`,
                                            backgroundColor: stage.color,
                                        }}
                                    />
                                </div>
                                {i < pipelineFunnel.length - 1 && (
                                    <div className="flex justify-center opacity-25">
                                        <ArrowDown className="w-2.5 h-2.5 text-slate-600 dark:text-zinc-400" />
                                    </div>
                                )}
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card className={CRM_UI.surfaceCard}>
                    <CardHeader className="px-3.5 py-2.5 pb-1.5">
                        <CardTitle className={CRM_UI.sectionTitle}>
                            <CalendarDays className="w-3.5 h-3.5 text-primary" />
                            Upcoming Departures
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3.5 pb-3.5 pt-1 space-y-3">
                        <div className="grid grid-cols-2 gap-2.5">
                            <div className="p-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-center">
                                <p className="text-[9px] text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-0.5 font-bold">
                                    This Month
                                </p>
                                <p className="text-xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
                                    {departureCalendarStats.thisMonth}
                                </p>
                            </div>
                            <div className="p-2.5 bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-center">
                                <p className="text-[9px] text-slate-600 dark:text-zinc-400 uppercase tracking-wider mb-0.5 font-bold">
                                    Next Month
                                </p>
                                <p className="text-xl font-black text-slate-900 dark:text-white tracking-tight tabular-nums">
                                    {departureCalendarStats.nextMonth}
                                </p>
                            </div>
                        </div>
                        <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/5 space-y-2">
                            <p className="text-[9px] text-slate-600 dark:text-zinc-400 uppercase tracking-wider font-bold">
                                Seasonality
                            </p>
                            <div className="h-[110px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <RechartsBarChart data={seasonalityChart}>
                                        <XAxis
                                            dataKey="month"
                                            tick={{ fontSize: 9, fill: "#94a3b8" }}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <YAxis hide />
                                        <Tooltip
                                            contentStyle={{
                                                background: "#0c0c0e",
                                                border: "1px solid rgba(255,255,255,0.1)",
                                                borderRadius: "10px",
                                                fontSize: "10px",
                                                color: "#fff",
                                            }}
                                        />
                                        <Bar dataKey="trips" radius={[3, 3, 0, 0]} barSize={14} fill="#94a3b8" />
                                    </RechartsBarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Recent Activity */}
            <Card className={CRM_UI.surfaceCard}>
                <CardHeader className="flex flex-row items-center justify-between px-3.5 py-2.5 pb-1.5">
                    <CardTitle className={CRM_UI.sectionTitle}>
                        <Activity className="w-3.5 h-3.5 text-primary" />
                        Recent Activity
                        {unreadActivitiesCount > 0 && (
                            <span className="ml-1 text-[9px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold">
                                {unreadActivitiesCount} new
                            </span>
                        )}
                    </CardTitle>
                    {handleOpenActivitySheet && (
                        <button
                            type="button"
                            onClick={handleOpenActivitySheet}
                            className="text-[10px] font-bold text-primary hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider cursor-pointer"
                        >
                            View All
                        </button>
                    )}
                </CardHeader>
                <CardContent className="px-3.5 pb-3 pt-1">
                    {recentActivity.length === 0 ? (
                        <p className="text-xs text-slate-600 dark:text-zinc-400 text-center py-5 font-medium">
                            No recent activity
                        </p>
                    ) : (
                        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                            {recentActivity.slice(0, 10).map((activity) => (
                                <div
                                    key={activity.id}
                                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-slate-50/70 dark:bg-white/[0.02] hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors border border-slate-200/60 dark:border-white/[0.06]"
                                >
                                    <div className="w-7 h-7 rounded-lg shrink-0 bg-primary/10 flex items-center justify-center">
                                        {activity.icon === "user" ? (
                                            <User className="w-3.5 h-3.5 text-primary" />
                                        ) : (
                                            <Plane className="w-3.5 h-3.5 text-primary" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2">
                                        <p className="text-xs text-slate-900 dark:text-zinc-100 font-semibold truncate">
                                            {activity.label}
                                        </p>
                                        <p className="text-[10px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 font-medium shrink-0 tabular-nums">
                                            <Clock className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                                            {activity.time instanceof Date
                                                ? activity.time.toLocaleDateString("en-IN", {
                                                      day: "2-digit",
                                                      month: "short",
                                                      year: "numeric",
                                                  })
                                                : "Unknown"}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};
