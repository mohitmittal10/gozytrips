import React from "react";
import { Plus, FileText, Plane, Car, Bus, Hotel } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CRM_UI } from "../config/crm-ui";
import { CrmEmptyState } from "./CrmPrimitives";

interface Booking {
    id: string;
    title: string;
    service_type: string;
    net_cost?: number;
    markup_percentage?: number;
}

interface BookingsViewProps {
    bookings: Booking[];
    bookingsLoading: boolean;
    setIsBookingDialogOpen: (open: boolean) => void;
    setBookings: (bookings: any[]) => void;
    setSelectedBooking: (booking: any) => void;
    user: any;
}

export const BookingsView = ({
    bookings,
    bookingsLoading,
    setIsBookingDialogOpen,
    setSelectedBooking,
}: BookingsViewProps) => {
    const getIcon = (type: string) => {
        switch (type) {
            case "flight":
                return <Plane className="w-4 h-4 text-blue-400" />;
            case "cab":
                return <Car className="w-4 h-4 text-yellow-400" />;
            case "bus":
                return <Bus className="w-4 h-4 text-green-400" />;
            case "train":
                return <Bus className="w-4 h-4 text-orange-400" />;
            case "hotel":
                return <Hotel className="w-4 h-4 text-purple-400" />;
            default:
                return <FileText className="w-4 h-4 text-slate-600 dark:text-gray-400" />;
        }
    };

    return (
        <div className="space-y-3">
            {bookingsLoading ? (
                <div className="crm-booking-grid">
                    {[1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className={cn(CRM_UI.surfaceCard, "p-3.5 h-20 animate-pulse")}
                        />
                    ))}
                </div>
            ) : bookings.length === 0 ? (
                <CrmEmptyState
                    icon={<FileText className="w-9 h-9" />}
                    title="No Standalone Bookings"
                    description="Create a quick booking for a cab, flight, or hotel independent of a full trip."
                    action={
                        <Button
                            onClick={() => setIsBookingDialogOpen(true)}
                            className={CRM_UI.primaryCtaBtn}
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Create First Booking
                        </Button>
                    }
                />
            ) : (
                <div className="crm-booking-grid">
                    {bookings.map((booking) => (
                        <div
                            key={booking.id}
                            onClick={() => setSelectedBooking(booking)}
                            className={cn(
                                CRM_UI.surfaceInteractive,
                                "p-3.5 relative overflow-hidden"
                            )}
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                                    {getIcon(booking.service_type)}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h4 className="font-bold text-slate-900 dark:text-white text-xs leading-snug group-hover:text-primary transition-colors truncate">
                                        {booking.title}
                                    </h4>
                                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 uppercase tracking-wider font-semibold mt-0.5 truncate">
                                        {booking.service_type}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
