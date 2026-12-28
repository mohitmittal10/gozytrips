// Handles the conditional rendering of the 4 tabs, each wrapped in an Error Boundary
import React, { useEffect, useRef, useCallback, useMemo } from 'react';
import { Sparkles } from "@/components/icons";
import type { ActiveLabTab } from '@/types/the-lab';
import type { EnquiryPrefillContext } from '@/lib/the-lab/enquiry-prefill';
import { ItineraryErrorBoundary } from './ItineraryErrorBoundary';

// Components
import ItineraryTimeline from "@/components/itinerary-timeline";
import HotelFlightEditor from "@/components/hotel-flight-editor";
import PricingModule from "@/components/pricing-module";

import { ItineraryProvider, ItineraryContext } from "@/contexts/itinerary-context";
import { TheLabHistory } from "./TheLabHistory";
import TheLabForm from "./TheLabForm";
import { TheLabInclusions } from "./TheLabInclusions";

// Memoized versions
const MemoizedItineraryTimeline = React.memo(ItineraryTimeline);
const MemoizedHotelFlightEditor = React.memo(HotelFlightEditor);
const MemoizedPricingModule = React.memo(PricingModule);

// Internal helper for Pricing context sync
// Syncs pricing from the ItineraryProvider context back UP to the parent state.
// This is necessary because the PricingModule dispatches UPDATE_PRICING to the
// context, but the parent (index.tsx) needs the updated pricing in its own state
// so that saveAll can persist it to the database.
const PricingSync = React.memo(({ onChange }: { onChange: (pricing: any) => void }) => {
  const ctx = React.useContext(ItineraryContext);
  const contextPricing = ctx?.state?.pricing;
  const lastPricingRef = useRef<string>("");
  
  useEffect(() => {
    if (!contextPricing) return;
    const currentPricingStr = JSON.stringify(contextPricing);
    if (lastPricingRef.current !== currentPricingStr) {
      onChange(contextPricing);
      lastPricingRef.current = currentPricingStr;
    }
  }, [contextPricing, onChange]);
  
  return null;
});

/**
 * LogisticsSync — bridges the Zustand lab store into the ItineraryContext used
 * by PricingModule. The ItineraryProvider is only seeded once at mount, so any
 * hotels/flights/cabs/buses added or edited in the Logistics tab after mount
 * would not be visible to the Financial tab without this sync.
 *
 * It dispatches the four SET_* actions whenever the prop arrays change identity,
 * keeping the context in lockstep with the store without a full provider remount.
 */
const LogisticsSync = React.memo(function LogisticsSync({
  hotels, flights, cabs, buses, itinerary,
}: { hotels: any[]; flights: any[]; cabs: any[]; buses: any[]; itinerary?: any[] }) {
  const ctx = React.useContext(ItineraryContext);

  const hotelsKey = useMemo(() => JSON.stringify(hotels), [hotels]);
  const flightsKey = useMemo(() => JSON.stringify(flights), [flights]);
  const cabsKey = useMemo(() => JSON.stringify(cabs), [cabs]);
  const busesKey = useMemo(() => JSON.stringify(buses), [buses]);
  const itineraryKey = useMemo(() => JSON.stringify(itinerary), [itinerary]);

  useEffect(() => {
    if (!ctx) return;
    ctx.dispatch({ type: 'SET_HOTELS', payload: hotels });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelsKey]);

  useEffect(() => {
    if (!ctx) return;
    ctx.dispatch({ type: 'SET_FLIGHTS', payload: flights });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightsKey]);

  useEffect(() => {
    if (!ctx) return;
    ctx.dispatch({ type: 'SET_CABS', payload: cabs });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cabsKey]);

  useEffect(() => {
    if (!ctx) return;
    ctx.dispatch({ type: 'SET_BUSES', payload: buses });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busesKey]);

  useEffect(() => {
    if (!ctx || !itinerary) return;
    ctx.dispatch({ type: 'SET_ITINERARY', payload: itinerary });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itineraryKey]);

  return null;
});

interface TheLabTabContentProps {
  currentTripId?: string | null;
  activeLabTab: ActiveLabTab;
  isGenerating: boolean;
  itinerary: any;
  setItinerary: (val: any) => void;
  isEditing: boolean;
  setIsEditing: (val: boolean) => void;
  hotels: any[];
  setHotels: (val: any[]) => void;
  flights: any[];
  setFlights: (val: any[]) => void;
  cabs: any[];
  setCabs: (val: any[]) => void;
  buses: any[];
  setBuses: (val: any[]) => void;
  showTimestamps: boolean;
  pricing: any;
  setPricing: (val: any) => void;
  agencySettings: any;
  handleSaveItinerary: (pricing?: any) => void;
  isSaving: boolean;
  handleDownloadPdf?: () => void;
  setCurrentTripId: (id: string | null) => void;
  setActiveLabTab: (tab: ActiveLabTab) => void;
  // Form props
  form: any;
  currentStep: number;
  setCurrentStep: (val: number) => void;
  onNext: () => void;
  onSubmit: (values: any) => void;
  handleCreateNew: () => void;
  inclusions: string;
  setInclusions: (val: string) => void;
  exclusions: string;
  setExclusions: (val: string) => void;
  termsAndConditions: string;
  setTermsAndConditions: (val: string) => void;
  cancellationPolicy: string;
  setCancellationPolicy: (val: string) => void;
  paymentMethods: string;
  setPaymentMethods: (val: string) => void;
  enquiryContext?: EnquiryPrefillContext | null;
}

const TheLabTabContent = React.memo(function TheLabTabContent({
  currentTripId,
  activeLabTab, isGenerating, itinerary, setItinerary,
  isEditing, setIsEditing, hotels, setHotels, flights, setFlights, cabs, setCabs, buses, setBuses,
  showTimestamps, pricing, setPricing, 
  agencySettings, handleSaveItinerary, isSaving, handleDownloadPdf,
  setCurrentTripId, setActiveLabTab,
  form, currentStep, setCurrentStep, onNext, onSubmit,
  handleCreateNew,
  inclusions,
  setInclusions,
  exclusions,
  setExclusions,
  termsAndConditions,
  setTermsAndConditions,
  cancellationPolicy,
  setCancellationPolicy,
  paymentMethods,
  setPaymentMethods,
  enquiryContext,
}: TheLabTabContentProps) {

  // Determine which itinerary-dependent tabs are actually available
  const hasItinerary = Boolean(itinerary?.itinerary?.length);

  // Stable callbacks — must be defined before JSX so hooks are not called conditionally.
  // Wrapping in useCallback prevents new references on every render, which would defeat
  // React.memo on MemoizedItineraryTimeline and cause visible flicker when switching tabs.
  const handleItineraryChange = useCallback((updatedItinerary: any) => {
    // setItinerary is setItineraryWithHistory — it takes a plain value, not a functional updater.
    // We read the current itinerary from the prop via the closure; the callback is re-created
    // when itinerary changes so this is always fresh.
    if (itinerary) {
      setItinerary({ ...itinerary, itinerary: updatedItinerary });
    }
  }, [setItinerary, itinerary]);

  const handlePaxChange = useCallback((pax: { adultPax: number; childPax: number; infantPax: number }) => {
    setPricing({ ...(pricing || {}), ...pax } as any);
  }, [setPricing, pricing]);

  return (
    <>
      {/* Tab Content - Timeline */}
      <div className={activeLabTab !== 'itinerary' || !hasItinerary ? 'hidden' : undefined}>
        <ItineraryErrorBoundary onReset={() => setItinerary(null)} fallbackMessage="Timeline failed to render.">
          <div className="relative rounded-xl sm:rounded-2xl border border-slate-300/60 dark:border-white/[0.06] p-3 sm:p-4 md:p-5 backdrop-blur-sm overflow-hidden bg-[#EFECE5]/95 dark:bg-[#0A0A0B]/95">
            <MemoizedItineraryTimeline
              itinerary={itinerary?.itinerary || []}
              isLoading={isGenerating}
              editable={isEditing}
              onEditingChange={setIsEditing}
              onItineraryChange={handleItineraryChange}
              showTimestamps={showTimestamps}
              currency={pricing?.currency}
              destinations={form?.getValues?.()?.destinations || itinerary?.destinations}
              adultPax={pricing?.adultPax ?? 2}
              childPax={pricing?.childPax ?? 0}
              infantPax={pricing?.infantPax ?? 0}
              onPaxChange={handlePaxChange}
            />
          </div>
        </ItineraryErrorBoundary>
      </div>

      {/* Tab Content - Inclusions — always mounted when itinerary exists, hidden via CSS */}
      {hasItinerary && (
        <div className={activeLabTab !== 'inclusions' ? 'hidden' : undefined}>
          <ItineraryErrorBoundary onReset={() => {}} fallbackMessage="Inclusions editor failed to load.">
            <TheLabInclusions
              inclusions={inclusions}
              setInclusions={setInclusions}
              exclusions={exclusions}
              setExclusions={setExclusions}
              termsAndConditions={termsAndConditions}
              setTermsAndConditions={setTermsAndConditions}
              cancellationPolicy={cancellationPolicy}
              setCancellationPolicy={setCancellationPolicy}
              paymentMethods={paymentMethods}
              setPaymentMethods={setPaymentMethods}
            />
          </ItineraryErrorBoundary>
        </div>
      )}

      {/* Tab Content - Logistics (Hotels & Flights) — always mounted when itinerary exists */}
      {hasItinerary && (
        <div className={activeLabTab !== 'flights-hotels' ? 'hidden' : undefined}>
          <ItineraryErrorBoundary onReset={() => {}} fallbackMessage="Logistics editor failed to load.">
            <MemoizedHotelFlightEditor
              hotels={hotels}
              flights={flights}
              cabs={cabs}
              buses={buses}
              totalDays={itinerary?.itinerary?.length || 0}
              currency={pricing?.currency}
              onHotelsChange={setHotels}
              onFlightsChange={setFlights}
              onCabsChange={setCabs}
              onBusesChange={setBuses}
            />
          </ItineraryErrorBoundary>
        </div>
      )}

      {/* Tab Content - Financials (Pricing) — always mounted when itinerary exists */}
      {hasItinerary && (
        <div className={activeLabTab !== 'pricing' ? 'hidden' : undefined}>
          <ItineraryErrorBoundary onReset={() => setPricing(undefined)} fallbackMessage="Pricing module failed to load.">
            <ItineraryProvider
              key={`pricing-provider-${currentTripId ?? 'new'}-${itinerary?.itinerary?.length}`}
              initialTrip={{
                id: currentTripId,
                itinerary: itinerary?.itinerary || [],
                hotels,
                flights,
                cabs,
                buses,
                pricing: pricing || (agencySettings ? {
                  currency: agencySettings.default_currency,
                  markupType: agencySettings.default_markup_type,
                  markupValue: agencySettings.default_markup_value,
                  taxPercentage: agencySettings.default_tax_percentage,
                  adultPax: 2,
                  childPax: 0,
                  infantPax: 0,
                  milestones: [],
                } as any : undefined),
              }}
            >
              <PricingSync onChange={setPricing} />
              <LogisticsSync hotels={hotels} flights={flights} cabs={cabs} buses={buses} itinerary={itinerary?.itinerary || []} />
              <MemoizedPricingModule onSave={handleSaveItinerary} isSaving={isSaving} onExportPdf={handleDownloadPdf} />
            </ItineraryProvider>
          </ItineraryErrorBoundary>
        </div>
      )}

      {/* Tab Content - History — always mounted, hidden via CSS */}
      <div className={activeLabTab !== 'history' ? 'hidden' : undefined}>
        <ItineraryErrorBoundary onReset={() => {}} fallbackMessage="History failed to load.">
          <TheLabHistory 
            setCurrentTripId={setCurrentTripId} 
            setActiveLabTab={setActiveLabTab} 
            handleCreateNew={handleCreateNew}
          />
        </ItineraryErrorBoundary>
      </div>

      {/* Tab Content - New Trip — always mounted, hidden via CSS */}
      <div className={activeLabTab !== 'new' ? 'hidden' : undefined}>
        <ItineraryErrorBoundary onReset={() => {}} fallbackMessage="Form failed to load.">
          <div className="mt-2 flex flex-col items-center animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="w-full max-w-3xl bg-white/90 dark:bg-[#0a0a0b]/85 border border-slate-300/60 dark:border-white/[0.08] backdrop-blur-xl rounded-2xl p-5 sm:p-6 lg:p-7 shadow-xl dark:shadow-[0_24px_48px_rgba(0,0,0,0.5)]">
              <div className="mb-5 text-center">
                {enquiryContext ? (
                  <>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/25 text-purple-600 dark:text-purple-300 text-[11px] font-bold uppercase tracking-wider mb-2.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Lead Enquiry Prefilled · {enquiryContext.clientName}
                    </div>
                    <h2 className="text-xl sm:text-[22px] font-bold text-slate-900 dark:text-white tracking-tight">
                      Review &amp; Generate Itinerary
                    </h2>
                    <p className="text-slate-600 dark:text-zinc-400 text-[13px] mt-1.5 max-w-lg mx-auto">
                      Use the section tabs below to review or edit each part of the client&apos;s request, then confirm to generate.
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-xl sm:text-[22px] font-bold text-slate-900 dark:text-white uppercase tracking-tight">Plan Your Escape</h2>
                    <p className="text-zinc-500 text-[13px] mt-1.5">Define the parameters of your next unforgettable journey.</p>
                  </>
                )}
              </div>
              <TheLabForm 
                form={form} 
                currentStep={currentStep} 
                setCurrentStep={setCurrentStep} 
                onNext={onNext} 
                onSubmit={onSubmit} 
                isGenerating={isGenerating} 
                isActive={activeLabTab === 'new'}
                enquiryContext={enquiryContext}
              />
            </div>
          </div>
        </ItineraryErrorBoundary>
      </div>

      {/* Tab Content - Empty/Welcome State (conditionally rendered — no state to preserve) */}
      {!hasItinerary && !isGenerating && activeLabTab !== 'history' && activeLabTab !== 'new' && (
        <div className="flex flex-col items-center justify-center py-16 text-center px-4 animate-in fade-in duration-1000">
           <div className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500/20 to-emerald-500/20 flex items-center justify-center mb-5 shadow-2xl">
              <Sparkles className="w-8 h-8 text-purple-400 animate-pulse" />
           </div>
           <h2 className="text-xl sm:text-[22px] font-bold text-slate-900 dark:text-white mb-2 uppercase tracking-wider">Wander Labs</h2>
           <p className="text-zinc-500 max-w-md mx-auto text-[13px] leading-relaxed mb-6">
             Select a trip from your history or click the Plus button to start designing your next journey.
           </p>
        </div>
      )}
    </>
  );
});

export default TheLabTabContent;


