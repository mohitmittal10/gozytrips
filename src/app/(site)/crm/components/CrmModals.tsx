"use client";

import React, { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useCrmContext } from "../context/CrmContext";
import { useClients } from "@/lib/hooks/use-clients";
import { useAuth } from "@/contexts/auth-context";
import { useReferenceOptions } from "@/hooks/use-reference-options";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { getAvatarColor } from "@/lib/utils";
import { getTripCost } from "../utils/metrics-utils";
import { CRM_UI } from "../config/crm-ui";
import { History, UserPlus, Plane, Activity, Clock, Eye } from "@/components/icons";

import type { SavedItinerary } from "@/components/trip-card";
import type { PdfTheme } from "@/components/pdf-template";
import { getMergedPdfThemeOptions } from "@/components/pdf/theme-config";
import type { FlatTrip } from "./TripDetailSheet";

import { ClientProfileSheet } from "./ClientProfileSheet";
import { TripDetailSheet } from "./TripDetailSheet";
import { ClientDialog } from "@/components/client-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

const ItineraryTimeline = dynamic(() => import("@/components/itinerary-timeline"), { ssr: false });
const PdfPreviewEditor = dynamic(() => import("@/components/pdf-preview-editor").then(mod => mod.PdfPreviewEditor), { ssr: false });
const FinancesSheet = dynamic(() => import("@/components/finances-sheet").then(mod => mod.FinancesSheet), { ssr: false });
const ImportBackupModal = dynamic(() => import("@/components/import-backup-modal").then(mod => mod.ImportBackupModal), { ssr: false });
const StandaloneBookingDialog = dynamic(() => import("@/components/standalone-bookings/booking-dialog").then(mod => mod.StandaloneBookingDialog), { ssr: false });
const BookingDetailSheet = dynamic(() => import("./BookingDetailSheet").then(mod => mod.BookingDetailSheet), { ssr: false });

export function CrmModals() {
    const context = useCrmContext();
    const { 
        selectedClient, setSelectedClient, 
        selectedFlatTrip, setSelectedFlatTrip,
        showModal, setShowModal,
        selectedTripForModal, setSelectedTripForModal,
        isPreviewOpen, setIsPreviewOpen,
        selectedTheme, setSelectedTheme,
        editingClient, setEditingClient,
        isEditDialogOpen, setIsEditDialogOpen,
        isFinancesOpen, setIsFinancesOpen,
        financesTrip, setFinancesTrip,
        isImportModalOpen, setIsImportModalOpen,
        isBookingDialogOpen, setIsBookingDialogOpen,
        selectedBooking, setSelectedBooking,
        isAddClientOpen, setIsAddClientOpen,
        isActivitySheetOpen, setIsActivitySheetOpen,
        deleting, deletingBookingId, data
    } = context;

    const { options: itineraryStatuses } = useReferenceOptions('itinerary_status');
    const { options: themeOptions } = useReferenceOptions("pdf_theme");
    const pdfThemeOptions = getMergedPdfThemeOptions(themeOptions);
    const { updateClient, createClient: _createClient, fetchClients } = useClients();
    const { user, userProfile, agencySettings, updatePreferences } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const supabase = createSupabaseClient();
    
    // Status history is mostly an in-memory audit trail, we can keep it local to Modals for now
    const [statusHistory, setStatusHistory] = useState<Record<string, { status: string; timestamp: string; by: string }[]>>({});
    const [isRefreshing, setIsRefreshing] = useState(false);

    const handleDuplicateTrip = async (trip: SavedItinerary) => {
        try {
            setIsRefreshing(true);
            const { data: newTrip, error } = await supabase
                .from('itineraries')
                .insert([{
                    user_id: user?.id,
                    title: `Copy of ${trip.title}`,
                    itinerary_data: trip.itinerary_data,
                    status: 'draft',
                    client_id: null,
                    trip_id: `DRF-${Date.now()}`,
                    draft_source_itinerary_id: trip.id,
                    generation_preferences: (trip as any).generation_preferences || {},
                    selected_theme: (trip as any).selected_theme || 'classic',
                    show_timestamps: (trip as any).show_timestamps ?? true
                }])
                .select()
                .single();

            if (error) throw error;
            toast({ title: 'Success', description: 'Opening a copy in the The Lab...' });
            router.push(`/the-lab?itineraryId=${newTrip.id}`);
        } catch (error: any) {
            console.error(error);
            toast({ title: 'Error', description: error.message || 'Failed to duplicate trip', variant: 'destructive' });
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleDownloadPdf = () => {
        if (!selectedTripForModal) return;
        setIsPreviewOpen(true);
    };

    const handleTripStatusChange = useCallback(async (tripId: string, newStatus: string) => {
        const ownerClient = data.data.enrichedClients.find(c => c.allTrips.some(t => t.id === tripId));
        if (!ownerClient) {
            toast({ variant: "destructive", title: "Error", description: "Could not find the trip's client." });
            return;
        }
        await data.actions.handleStatusChange(ownerClient.id, tripId, newStatus);
    }, [data.data.enrichedClients, data.actions]);

    const selectedClientForTrip = React.useMemo(() => {
        if (!selectedTripForModal || !selectedTripForModal.client_id) return null;
        return data.data.clients.find(c => c.id === selectedTripForModal.client_id) || null;
    }, [selectedTripForModal, data.data.clients]);

    const selectedClientForBooking = React.useMemo(() => {
        if (!selectedBooking || !selectedBooking.client_id) return null;
        return data.data.clients.find(c => c.id === selectedBooking.client_id) || null;
    }, [selectedBooking, data.data.clients]);

    return (
        <>
            <ClientProfileSheet
                selectedClient={selectedClient}
                setSelectedClient={setSelectedClient}
                statusHistory={statusHistory}
                itineraryStatuses={itineraryStatuses}
                handleStatusChange={data.actions.handleStatusChange}
                handleDuplicateTrip={handleDuplicateTrip}
                handleDeleteTrip={(id) => data.actions.handleDeleteTrip(id, () => {
                    setSelectedClient(prev => prev ? { ...prev, allTrips: prev.allTrips.filter(t => t.id !== id) } : null);
                })}
                deleting={deleting}
                setEditingClient={setEditingClient}
                setIsEditDialogOpen={setIsEditDialogOpen}
                setShowModal={setShowModal}
                setSelectedTripForModal={setSelectedTripForModal}

                getTripCost={getTripCost}
                onClientNotesUpdate={(clientId, newNotes) => {
                    data.actions.setEnrichedClients(prev => prev.map(c => c.id === clientId ? { ...c, notes: newNotes } : c));
                    if (selectedClient && selectedClient.id === clientId) {
                        setSelectedClient(prev => prev ? { ...prev, notes: newNotes } : null);
                    }
                }}
            />

            <TripDetailSheet
                trip={selectedFlatTrip}
                onClose={() => setSelectedFlatTrip(null)}
                itineraryStatuses={itineraryStatuses}
                onStatusChange={handleTripStatusChange}
                onViewItinerary={(flatTrip) => {
                    setSelectedTripForModal(flatTrip as unknown as SavedItinerary);
                    setShowModal(true);
                }}
                onDuplicate={async (flatTrip) => await handleDuplicateTrip(flatTrip as unknown as SavedItinerary)}
                onDelete={async (tripId) => {
                    await data.actions.handleDeleteTrip(tripId, () => setSelectedFlatTrip(null));
                }}
                deleting={deleting}
            />

            <Dialog open={showModal} onOpenChange={setShowModal}>
                <DialogContent className="max-w-4xl max-h-[82vh] overflow-y-auto bg-[#EFECE5]/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-300 dark:border-white/10 text-slate-900 dark:text-white shadow-2xl p-4 sm:p-5 rounded-xl">
                    <DialogHeader>
                        <DialogTitle className="text-sm font-bold">{selectedTripForModal?.title}</DialogTitle>
                        <DialogDescription className="text-xs text-slate-600 dark:text-zinc-400">{selectedTripForModal?.description}</DialogDescription>
                        <div className="flex flex-wrap items-center gap-2 mt-2.5">
                            <Select 
                                value={selectedTheme} 
                                onValueChange={async (value) => {
                                    const newTheme = value as PdfTheme;
                                    setSelectedTheme(newTheme);
                                    await updatePreferences({ default_pdf_theme: newTheme });
                                    if (selectedTripForModal) {
                                        await supabase.from('itineraries').update({ selected_theme: newTheme }).eq('id', selectedTripForModal.id);
                                    }
                                }}
                            >
                                <SelectTrigger className="w-[170px] h-8 text-xs bg-slate-100 dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-900 dark:text-white rounded-lg">
                                    <SelectValue placeholder="Select PDF Format" />
                                </SelectTrigger>
                                <SelectContent className="bg-white/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-slate-300 dark:border-white/10 text-slate-900 dark:text-white">
                                    {pdfThemeOptions.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Button onClick={handleDownloadPdf} disabled={!selectedTripForModal} className={CRM_UI.primaryCtaBtn}>
                                <Eye className="w-3.5 h-3.5" /> Preview & Export
                            </Button>
                        </div>
                    </DialogHeader>
                    {selectedTripForModal && (
                        <div className="space-y-4">
                            <ItineraryTimeline
                                itinerary={selectedTripForModal.itinerary_data?.itinerary || []}
                                editable={false}
                                showDecorations={true}
                                destinations={(selectedTripForModal as any)?.destinations}
                            />
                        </div>
                    )}
                    <PdfPreviewEditor
                        isOpen={isPreviewOpen}
                        onOpenChange={setIsPreviewOpen}
                        templateProps={{
                            clientName: selectedClientForTrip?.name || "",
                            itinerary: selectedTripForModal?.itinerary_data,
                            title: selectedTripForModal?.title,
                            userProfile: userProfile,
                            agencySettings: agencySettings,
                            hotels: (selectedTripForModal?.itinerary_data as any)?.hotels || [],
                            flights: (selectedTripForModal?.itinerary_data as any)?.flights || [],
                            showTimestamps: (selectedTripForModal as any)?.show_timestamps ?? true,
                        }}
                        initialTheme={selectedTheme}
                        itineraryId={selectedTripForModal?.id}
                        filename={`${selectedTripForModal?.title || 'Itinerary'}.pdf`}
                    />
                </DialogContent>
            </Dialog>

            {/* Edit Client */}
            <ClientDialog
                isOpen={isEditDialogOpen}
                onOpenChange={setIsEditDialogOpen}
                client={editingClient}
                onSave={async (clientData) => {
                    if (editingClient) {
                        await updateClient(editingClient.id, clientData);
                        data.actions.setEnrichedClients(prev => prev.map(c => c.id === editingClient.id ? { ...c, ...clientData } : c));
                        if (selectedClient && selectedClient.id === editingClient.id) {
                            setSelectedClient(prev => prev ? { ...prev, ...clientData } : null);
                        }
                    }
                }}
            />

            {/* Add Client */}
            <ClientDialog
                isOpen={isAddClientOpen}
                onOpenChange={setIsAddClientOpen}
                client={null}
                onSave={async (clientData) => {
                    await _createClient(clientData);
                    toast({ title: "Success", description: "Client added successfully." });
                }}
            />

            <Sheet open={isActivitySheetOpen} onOpenChange={setIsActivitySheetOpen}>
                <SheetContent className="w-full sm:w-[480px] sm:max-w-[480px] bg-[#EFECE5]/95 dark:bg-[#0c0c0e]/95 backdrop-blur-2xl border-l border-slate-300 dark:border-white/10 text-slate-900 dark:text-white p-0 flex flex-col shadow-2xl">
                    <SheetHeader className="p-4 border-b border-slate-200 dark:border-zinc-800 space-y-1">
                        <SheetTitle className="text-base font-bold flex items-center gap-1.5"><History className="w-4 h-4 text-slate-900 dark:text-white" />Activity Center</SheetTitle>
                        <SheetDescription className="text-xs text-slate-600 dark:text-zinc-400">A complete history of all your CRM events.</SheetDescription>
                        <div className="flex gap-1.5 mt-2.5 overflow-x-auto pb-1 scrollbar-none">
                            {['all', 'client_added', 'trip_created', 'status_changed'].map(filter => (
                                <button
                                    key={filter}
                                    onClick={() => context.filters.setActivityFilter(filter)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${context.filters.activityFilter === filter ? 'bg-primary/10 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-primary/20 dark:border-zinc-700 font-semibold' : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-gray-400 border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-zinc-200'}`}
                                >
                                    {filter === 'all' && 'All Activity'}
                                    {filter === 'client_added' && 'New Clients'}
                                    {filter === 'trip_created' && 'New Trips'}
                                    {filter === 'status_changed' && 'Status Updates'}
                                </button>
                            ))}
                        </div>
                    </SheetHeader>
                    <div className="flex-1 overflow-y-auto p-3.5 space-y-1.5">
                        {data.data.recentActivity.filter(a => context.filters.activityFilter === 'all' || a.type === context.filters.activityFilter).length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-2 text-xs">
                                <History className="w-6 h-6 opacity-50" /><p>No activity found for this filter.</p>
                            </div>
                        ) : (
                            data.data.recentActivity.filter(a => context.filters.activityFilter === 'all' || a.type === context.filters.activityFilter).map((event) => (
                                <div key={event.id} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white/70 dark:bg-white/5 border border-slate-200/80 dark:border-white/5 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors">
                                    <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${event.icon === 'user' ? 'bg-purple-500/10' : event.icon === 'plane' ? 'bg-blue-500/10' : 'bg-green-500/10'}`}>
                                        {event.icon === 'user' ? <UserPlus className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> : event.icon === 'plane' ? <Plane className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> : <Activity className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs text-slate-900 dark:text-zinc-100 font-semibold leading-snug">{event.label}</p>
                                        <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1"><Clock className="w-2.5 h-2.5 text-slate-400 dark:text-zinc-400" />{event.time.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} at {event.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </SheetContent>
            </Sheet>

            <FinancesSheet isOpen={isFinancesOpen} onOpenChange={setIsFinancesOpen} trip={financesTrip} />
            
            <ImportBackupModal 
                isDataEmpty={!data.loading.clientsLoading && !data.loading.isComputing && data.data.clients.length === 0} 
                onImportSuccess={() => fetchClients()} 
                isOpen={isImportModalOpen}
                onOpenChange={setIsImportModalOpen}
            />

            <StandaloneBookingDialog
                isOpen={isBookingDialogOpen}
                onClose={() => setIsBookingDialogOpen(false)}
                onBookingCreated={() => data.actions.fetchWorkspaceData()}
            />

            <BookingDetailSheet
                booking={selectedBooking}
                onClose={() => setSelectedBooking(null)}
                onDelete={(id) => data.actions.handleDeleteBooking(id, context.setDeletingBookingId, () => setSelectedBooking(null))}
                deleting={deletingBookingId}
                client={selectedClientForBooking}
            />
        </>
    );
}

