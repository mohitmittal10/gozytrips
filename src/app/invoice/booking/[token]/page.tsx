import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrencySymbol } from "@/lib/utils/currency";
import { DEFAULT_CURRENCY } from "@/types/pricing";
import {
    FileText,
    Plane,
    Car,
    Bus,
    Hotel,
    Users,
    Hash,
    MapPin,
    Phone,
    Mail,
    Train,
} from "@/components/icons";

export const revalidate = 0;

function getServiceIcon(type: string) {
    switch (type) {
        case "flight": return <Plane className="w-4 h-4 inline-block mr-1 text-sky-500" />;
        case "cab": return <Car className="w-4 h-4 inline-block mr-1 text-emerald-500" />;
        case "bus": return <Bus className="w-4 h-4 inline-block mr-1 text-amber-500" />;
        case "train": return <Train className="w-4 h-4 inline-block mr-1 text-indigo-500" />;
        case "hotel": return <Hotel className="w-4 h-4 inline-block mr-1 text-purple-500" />;
        default: return <FileText className="w-4 h-4 inline-block mr-1 text-slate-500" />;
    }
}

export default async function BookingInvoicePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    const supabaseAdmin = createAdminClient();

    // 1. Fetch the standalone booking securely via share_token (narrow columns)
    const { data: bookingData, error: bookingError } = await (supabaseAdmin as any)
        .from("standalone_bookings")
        .select("id, user_id, client_id, title, service_type, status, created_at, currency, net_cost, markup_percentage, booking_details, share_token, share_enabled")
        .eq("share_token", token as any)
        .eq("share_enabled", true as any)
        .single();

    if (bookingError || !bookingData) {
        return notFound();
    }

    const booking = bookingData as any;

    // 2. Fetch agent profile (public invoice fields only)
    const { data: profData } = await supabaseAdmin
        .from("user_profiles")
        .select("company_name, full_name, business_email, email, business_phone")
        .eq("id", booking.user_id)
        .single();

    const profile = profData as any;

    // 3. Fetch agency settings
    const { data: settingsData } = await supabaseAdmin
        .from("agency_settings")
        .select("default_currency, bank_details, terms_conditions, agent_signature")
        .eq("user_id", booking.user_id)
        .single();

    const agencySettings = settingsData as any;

    // 4. Fetch client details if client_id exists
    let client: any = null;
    if (booking.client_id) {
        const { data: clientData } = await supabaseAdmin
            .from("clients")
            .select("id, name, email, phone")
            .eq("id", booking.client_id)
            .single();
        client = clientData;
    }

    const currencyCode = booking.currency || agencySettings?.default_currency || DEFAULT_CURRENCY;
    const currencySymbol = getCurrencySymbol(currencyCode as any);
    const netCost = Number(booking.net_cost) || 0;
    const markup = Number(booking.markup_percentage) || 0;
    const subtotal = netCost * (1 + markup / 100);
    const markupAmount = subtotal - netCost;
    const taxPercentage = Number(booking.booking_details?.tax_percentage) || 0;
    const taxAmount = subtotal * (taxPercentage / 100);
    const grossTotal = subtotal + taxAmount;
    const paidAmount = Number(booking.booking_details?.paid_amount) || 0;
    const balanceDue = Math.max(0, grossTotal - paidAmount);

    const formatDate = (dateStr: string) => {
        if (!dateStr) return "—";
        return new Date(dateStr).toLocaleDateString("en-US", {
            day: "numeric",
            month: "long",
            year: "numeric",
        });
    };

    return (
        <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto space-y-8">

                {/* Agency Header */}
                <div className="text-center space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                        {profile?.company_name || profile?.full_name || "Travel Agency"}
                    </h1>
                    <p className="text-zinc-500 dark:text-zinc-400 text-sm">
                        {[profile?.business_email || profile?.email, profile?.business_phone].filter(Boolean).join(" | ")}
                    </p>
                </div>

                {/* Invoice Card */}
                <div className="bg-white dark:bg-zinc-900 shadow-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">

                    {/* Card Header */}
                    <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-4 sm:px-8 py-5 sm:py-6">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-widest mb-1">Invoice</p>
                                <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 break-words">{booking.title}</h2>
                                <p className="text-zinc-500 text-sm mt-1 capitalize inline-flex items-center gap-1.5">{getServiceIcon(booking.service_type)} <span>{booking.service_type} Booking</span></p>
                            </div>
                            <div className="sm:text-right shrink-0">
                                <p className="text-xs text-slate-600 dark:text-zinc-400">Reference</p>
                                <p className="text-sm font-mono font-bold text-zinc-600 dark:text-zinc-400 uppercase">
                                    {booking.id.split("-")[0]}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                                    Issued: {formatDate(booking.created_at)}
                                </p>
                            </div>
                        </div>

                        {/* Status Badge */}
                        <div className="mt-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize
                                ${booking.status === "confirmed" ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" :
                                booking.status === "cancelled" ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" :
                                "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"}`}>
                                {booking.status || "Draft"}
                            </span>
                        </div>
                    </div>

                    <div className="px-4 sm:px-8 py-5 sm:py-6 space-y-6 sm:space-y-8">

                        {/* Client & Agent Details */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            {/* Bill To (Client) */}
                            <div>
                                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-widest mb-2">Bill To</p>
                                {client ? (
                                    <div className="space-y-1">
                                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">{client.name}</p>
                                        {client.email && (
                                            <p className="text-sm text-zinc-500 flex items-center gap-1.5">
                                                <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                                <span>{client.email}</span>
                                            </p>
                                        )}
                                        {client.phone && (
                                            <p className="text-sm text-zinc-500 flex items-center gap-1.5">
                                                <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                                <span>{client.phone}</span>
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-600 dark:text-zinc-400 italic">No client assigned</p>
                                )}
                            </div>

                            {/* Agent Contact */}
                            <div>
                                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-widest mb-2">Your Agent</p>
                                <div className="space-y-1">
                                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                                        {profile?.full_name || profile?.company_name || "Your Travel Agent"}
                                    </p>
                                    {(profile?.business_email || profile?.email) && (
                                        <p className="text-sm text-zinc-500 flex items-center gap-1.5">
                                            <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                            <span>{profile?.business_email || profile?.email}</span>
                                        </p>
                                    )}
                                    {profile?.business_phone && (
                                        <p className="text-sm text-zinc-500 flex items-center gap-1.5">
                                            <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                                            <span>{profile.business_phone}</span>
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Booking Details */}
                        <div>
                            <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-widest mb-3">Booking Details</p>
                            <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl border border-zinc-100 dark:border-zinc-800 overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-zinc-100 dark:bg-zinc-800">
                                        <tr>
                                            <th className="px-3.5 sm:px-5 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">Description</th>
                                            <th className="px-3.5 sm:px-5 py-3 text-right text-xs font-semibold text-zinc-500 uppercase tracking-wider">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr className="border-t border-zinc-100 dark:border-zinc-800">
                                            <td className="px-3.5 sm:px-5 py-4">
                                                <p className="font-medium text-zinc-900 dark:text-zinc-100">{booking.title}</p>
                                                <p className="text-xs text-zinc-500 mt-0.5 capitalize">{booking.service_type} — {booking.booking_details?.provider || "N/A"}</p>
                                                {booking.booking_details?.pnr_or_confirmation && (
                                                    <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">PNR: {booking.booking_details.pnr_or_confirmation}</p>
                                                )}
                                                {booking.booking_details?.passengers && (
                                                    <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">{booking.booking_details.passengers} Passenger(s)</p>
                                                )}
                                            </td>
                                            <td className="px-3.5 sm:px-5 py-4 text-right font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                                {currencySymbol}{grossTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    </tbody>
                                    <tfoot className="border-t-2 border-zinc-200 dark:border-zinc-700 divide-y divide-zinc-100 dark:divide-zinc-800">
                                        {taxPercentage > 0 && (
                                            <>
                                                <tr>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right text-xs text-zinc-500 uppercase tracking-wider">Subtotal</td>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                                        {currencySymbol}{subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                                <tr>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right text-xs text-zinc-500 uppercase tracking-wider">GST / Tax ({taxPercentage}%)</td>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                                        {currencySymbol}{taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                            </>
                                        )}
                                        <tr>
                                            <td className="px-3.5 sm:px-5 py-3 text-right text-sm font-semibold text-zinc-700 dark:text-zinc-300">Total</td>
                                            <td className="px-3.5 sm:px-5 py-3 text-right font-bold text-lg sm:text-xl text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                                {currencySymbol}{grossTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                        {paidAmount > 0 && (
                                            <>
                                                <tr>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">Amount Paid</td>
                                                    <td className="px-3.5 sm:px-5 py-2.5 text-right font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                                        -{currencySymbol}{paidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                                <tr className="bg-zinc-100/50 dark:bg-zinc-800/50 font-bold">
                                                    <td className="px-3.5 sm:px-5 py-3 text-right text-sm text-zinc-900 dark:text-zinc-100">Balance Due</td>
                                                    <td className="px-3.5 sm:px-5 py-3 text-right text-lg sm:text-xl text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                                        {currencySymbol}{balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                            </>
                                        )}
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        {/* Notes */}
                        {booking.booking_details?.notes && (
                            <div>
                                <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400 uppercase tracking-widest mb-2">Notes</p>
                                <p className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap leading-relaxed bg-zinc-50 dark:bg-zinc-800/30 rounded-xl p-4 border border-zinc-100 dark:border-zinc-800">
                                    {booking.booking_details.notes}
                                </p>
                            </div>
                        )}

                        {/* Payment & Bank Details */}
                        <div className="p-6 bg-zinc-50 dark:bg-zinc-800/30 rounded-2xl border border-zinc-100 dark:border-zinc-800">
                            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-3">Payment & Bank Details</h3>
                            {agencySettings?.bank_details ? (
                                <div className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap leading-relaxed">
                                    {agencySettings.bank_details}
                                </div>
                            ) : (
                                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                                    Thank you for your business. Please ensure payment is made before the service date. Contact your agent for any queries.
                                </p>
                            )}
                            {agencySettings?.terms_conditions && (
                                <div className="mt-6 pt-6 border-t border-zinc-200 dark:border-zinc-700">
                                    <h4 className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-widest mb-2">Terms & Conditions</h4>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-pre-wrap leading-relaxed">
                                        {agencySettings.terms_conditions}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Agent Signature */}
                        {agencySettings?.agent_signature && (
                            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                                <p className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap">
                                    {agencySettings.agent_signature}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <p className="text-center text-xs text-slate-600 dark:text-zinc-400">
                    This invoice was generated by {profile?.company_name || "your travel agent"} via Wander Labs.
                </p>
            </div>
        </div>
    );
}
