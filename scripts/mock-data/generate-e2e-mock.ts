import crypto from 'crypto';
import { calcPricingBreakdown, getItemBaseCostForPax } from '@/services/financial';
import { defaultPricingConfig, type ManualCostItem, type PricingConfig } from '@/types/pricing';
import { MOCK_CLIENTS, MOCK_TRIPS, STANDARD_TERMS } from './trips-data';

/**
 * Generates a deterministic UUID v4-shaped identifier from an arbitrary string key.
 * Scoped per userId so multiple workspaces can seed independently without ID/token collisions.
 */
export function deterministicUuid(seed: string): string {
  const hash = crypto.createHash('sha256').update(seed).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

export interface GenerateMockOptions {
  userId: string;
  /**
   * When true, generates deterministic unique share_tokens for shared itineraries,
   * standalone bookings, and enquiry forms. Set to false for portable JSON backups
   * that might be imported by multiple users.
   */
  includeShareTokens?: boolean;
}

export function generateE2EMockDataset({ userId, includeShareTokens = true }: GenerateMockOptions) {
  const idFor = (kind: string, key: string) => deterministicUuid(`gozytrips-mock:${userId}:${kind}:${key}`);
  const tokenFor = (kind: string, key: string) => deterministicUuid(`gozytrips-token:${userId}:${kind}:${key}`);

  const clientIds = new Map<string, string>();
  const clients = MOCK_CLIENTS.map((c) => {
    const id = idFor('client', c.key);
    clientIds.set(c.key, id);
    return {
      id,
      user_id: userId,
      name: c.name,
      email: c.email,
      phone: c.phone,
      notes: c.notes,
      tags: c.tags,
      created_at: c.createdAt,
      updated_at: c.createdAt,
    };
  });

  const itineraries: any[] = [];
  const trip_line_items: any[] = [];
  const trip_payments: any[] = [];
  const trip_expenses: any[] = [];
  const itinerary_status_events: any[] = [];
  const itineraryIds = new Map<string, string>();
  const itineraryTokens = new Map<string, string>();

  for (const spec of MOCK_TRIPS) {
    const itineraryId = idFor('itinerary', spec.key);
    const clientId = clientIds.get(spec.clientKey) ?? null;
    itineraryIds.set(spec.key, itineraryId);

    const pax = {
      adultPax: spec.adultPax,
      childPax: spec.childPax,
      infantPax: spec.infantPax,
    };

    const hotels = spec.hotels.map((h, idx) => ({
      ...h,
      id: idFor('hotel', `${spec.key}:${idx}`),
    }));

    const flights = spec.flights.map((f, idx) => ({
      ...f,
      id: idFor('flight', `${spec.key}:${idx}`),
    }));

    const cabs = spec.cabs.map((c, idx) => ({
      ...c,
      id: idFor('cab', `${spec.key}:${idx}`),
    }));

    const buses = spec.buses.map((b, idx) => ({
      ...b,
      id: idFor('bus', `${spec.key}:${idx}`),
    }));

    const manualOptions: ManualCostItem[] = [];

    hotels.forEach((h) => {
      const net = getItemBaseCostForPax(h, pax);
      if (net > 0) {
        manualOptions.push({
          id: idFor('opt', `${spec.key}:hotel:${h.id}`),
          name: `${h.name} (${h.nights || 1}N)`,
          amount: net,
          type: 'total',
          category: 'Hotel',
          linkedItemId: h.id,
        });
        trip_line_items.push({
          id: idFor('line', `${spec.key}:hotel:${h.id}`),
          itinerary_id: itineraryId,
          title: `${h.name} (${h.nights || 1}N)`,
          category: 'hotel',
          net_cost: net,
          markup_percentage: spec.markupValue,
          currency: spec.currency,
          created_at: spec.createdAt,
          updated_at: spec.updatedAt,
        });
      }
    });

    flights.forEach((f) => {
      const net = getItemBaseCostForPax(f, pax);
      if (net > 0) {
        const title = `${f.airline} ${f.flightNumber} (${f.departureAirport} → ${f.arrivalAirport})`;
        manualOptions.push({
          id: idFor('opt', `${spec.key}:flight:${f.id}`),
          name: title,
          amount: net,
          type: 'total',
          category: 'Flight',
          linkedItemId: f.id,
        });
        trip_line_items.push({
          id: idFor('line', `${spec.key}:flight:${f.id}`),
          itinerary_id: itineraryId,
          title,
          category: 'flight',
          net_cost: net,
          markup_percentage: spec.markupValue,
          currency: spec.currency,
          created_at: spec.createdAt,
          updated_at: spec.updatedAt,
        });
      }
    });

    cabs.forEach((c) => {
      const net = getItemBaseCostForPax(c, pax);
      if (net > 0) {
        const title = `${c.vehicleType} — ${c.route}`;
        manualOptions.push({
          id: idFor('opt', `${spec.key}:cab:${c.id}`),
          name: title,
          amount: net,
          type: 'total',
          category: 'Transport',
          linkedItemId: c.id,
        });
        trip_line_items.push({
          id: idFor('line', `${spec.key}:cab:${c.id}`),
          itinerary_id: itineraryId,
          title,
          category: 'transport',
          net_cost: net,
          markup_percentage: spec.markupValue,
          currency: spec.currency,
          created_at: spec.createdAt,
          updated_at: spec.updatedAt,
        });
      }
    });

    buses.forEach((b) => {
      const net = getItemBaseCostForPax(b, pax);
      if (net > 0) {
        const title = `${b.busType} — ${b.route}`;
        manualOptions.push({
          id: idFor('opt', `${spec.key}:bus:${b.id}`),
          name: title,
          amount: net,
          type: 'total',
          category: 'Transport',
          linkedItemId: b.id,
        });
        trip_line_items.push({
          id: idFor('line', `${spec.key}:bus:${b.id}`),
          itinerary_id: itineraryId,
          title,
          category: 'transport',
          net_cost: net,
          markup_percentage: spec.markupValue,
          currency: spec.currency,
          created_at: spec.createdAt,
          updated_at: spec.updatedAt,
        });
      }
    });

    // Aggregate day-wise sightseeing/activity costs
    const totalActivityCost = spec.days.reduce(
      (sum, d) => sum + d.timeline.reduce((s, step) => s + (step.cost || 0), 0),
      0,
    );
    if (totalActivityCost > 0) {
      manualOptions.push({
        id: idFor('opt', `${spec.key}:activities`),
        name: 'Guided Sightseeing, Transfers & Attraction Passes',
        amount: totalActivityCost,
        type: 'total',
        category: 'Activity',
      });
      trip_line_items.push({
        id: idFor('line', `${spec.key}:activities`),
        itinerary_id: itineraryId,
        title: 'Guided Sightseeing, Transfers & Attraction Passes',
        category: 'activity',
        net_cost: totalActivityCost,
        markup_percentage: spec.markupValue,
        currency: spec.currency,
        created_at: spec.createdAt,
        updated_at: spec.updatedAt,
      });
    }

    (spec.extraOptions || []).forEach((extra, idx) => {
      const totalPax = Math.max(1, spec.adultPax + spec.childPax + spec.infantPax);
      const net = extra.type === 'per-person' ? extra.amount * totalPax : extra.amount;
      manualOptions.push({
        id: idFor('opt', `${spec.key}:extra:${idx}`),
        name: extra.name,
        amount: extra.amount,
        type: extra.type,
        category: extra.category,
      });
      trip_line_items.push({
        id: idFor('line', `${spec.key}:extra:${idx}`),
        itinerary_id: itineraryId,
        title: extra.name,
        category: extra.category.toLowerCase(),
        net_cost: net,
        markup_percentage: spec.markupValue,
        currency: spec.currency,
        created_at: spec.createdAt,
        updated_at: spec.updatedAt,
      });
    });

    const pricing: PricingConfig = {
      ...defaultPricingConfig,
      currency: spec.currency,
      markupType: spec.markupType,
      markupValue: spec.markupValue,
      taxPercentage: spec.taxPercentage,
      adultPax: spec.adultPax,
      childPax: spec.childPax,
      infantPax: spec.infantPax,
      milestones: [
        { id: 'm1', name: 'Advance Deposit', percentage: 40, dueDate: 'At booking confirmation' },
        { id: 'm2', name: 'Second Installment', percentage: 30, dueDate: '30 days before departure' },
        { id: 'm3', name: 'Final Balance', percentage: 30, dueDate: '10 days before departure' },
      ],
      manualOptions,
    };

    const itineraryDays = spec.days.map((d) => ({
      day: d.day,
      date: d.date,
      areaFocus: d.areaFocus,
      stayCity: d.stayCity,
      meals: d.meals,
      summary: d.summary,
      imageUrl: d.imageUrl,
      imageSearchTerm: d.imageSearchTerm,
      timeline: d.timeline,
    }));

    const breakdown = calcPricingBreakdown({
      itinerary: itineraryDays,
      hotels,
      flights,
      cabs,
      buses,
      pricing,
    });

    const clientPrice = Math.round(breakdown.finalTotal);
    const commissionAmount = Math.round((breakdown.markupAmount * spec.commissionRate) / 100);
    const shareToken = includeShareTokens && spec.shareEnabled ? tokenFor('itinerary-share', spec.key) : null;
    if (shareToken) itineraryTokens.set(spec.key, shareToken);

    const itineraryData = {
      title: spec.title,
      tripTitle: spec.title,
      daySummaries: spec.days.map((d) => d.summary),
      aboutPlace: spec.aboutPlace,
      itinerary: itineraryDays,
      hotels,
      flights,
      cabs,
      buses,
      pricing,
      inclusions: spec.inclusions,
      exclusions: spec.exclusions,
      termsAndConditions: spec.termsAndConditions,
      cancellationPolicy: spec.cancellationPolicy,
      paymentMethods: spec.paymentMethods,
    };

    const generationPreferences = {
      startingLocation: spec.startingLocation,
      endingLocation: spec.endingLocation,
      startDate: spec.startDate,
      endDate: spec.endDate,
      destinations: spec.destinations,
      tripType: spec.tripType,
      mealPlan: spec.mealPlan,
      travelMethods: spec.travelMethods,
      mustInclude: spec.mustInclude,
      avoid: spec.avoid,
      leisureTime: spec.leisureTime,
      leisureDay: spec.leisureDay,
      travelTimePreference: spec.travelTimePreference,
      title: spec.title,
      budget: spec.budget,
      hotels,
    };

    itineraries.push({
      id: itineraryId,
      user_id: userId,
      client_id: clientId,
      title: spec.title,
      description: spec.description,
      starting_location: spec.startingLocation,
      ending_location: spec.endingLocation,
      start_date: spec.startDate,
      end_date: spec.endDate,
      start_time: spec.startTime,
      end_time: spec.endTime,
      destinations: spec.destinations,
      budget: spec.budget,
      client_price: clientPrice,
      expected_value: clientPrice,
      currency: spec.currency,
      adult_pax: spec.adultPax,
      child_pax: spec.childPax,
      infant_pax: spec.infantPax,
      markup_type: spec.markupType,
      markup_value: spec.markupValue,
      tax_percentage: spec.taxPercentage,
      commission_rate: spec.commissionRate,
      commission_amount: commissionAmount,
      costing_type: 'manual',
      walking_distance: spec.walkingDistance,
      must_include: spec.mustInclude,
      avoid: spec.avoid,
      itinerary_data: itineraryData,
      generation_preferences: generationPreferences,
      status: spec.status,
      loss_reason: spec.lossReason || null,
      is_favourite: spec.isFavourite,
      selected_theme: spec.selectedTheme,
      show_prices: true,
      show_timestamps: true,
      optimization_count: spec.status === 'draft' ? 0 : 1,
      share_enabled: includeShareTokens ? spec.shareEnabled : false,
      share_token: shareToken,
      pdf_overrides: {},
      last_activity_at: spec.updatedAt,
      updated_financial_at: spec.updatedAt,
      created_at: spec.createdAt,
      updated_at: spec.updatedAt,
    });

    spec.payments.forEach((p, idx) => {
      trip_payments.push({
        id: idFor('payment', `${spec.key}:${idx}`),
        itinerary_id: itineraryId,
        amount: p.amount,
        date: p.date,
        method: p.method,
        type: p.type,
        reference: p.reference,
        notes: p.notes,
        created_at: p.date,
        updated_at: p.date,
      });
    });

    spec.expenses.forEach((e, idx) => {
      trip_expenses.push({
        id: idFor('expense', `${spec.key}:${idx}`),
        itinerary_id: itineraryId,
        category: e.category,
        vendor: e.vendor,
        description: e.description,
        amount: e.amount,
        date: e.date,
        is_paid: e.is_paid,
        created_at: e.date,
        updated_at: e.date,
      });
    });

    spec.statusTrail.forEach((ev, idx) => {
      itinerary_status_events.push({
        id: idFor('status-event', `${spec.key}:${idx}`),
        user_id: userId,
        itinerary_id: itineraryId,
        from_status: ev.from,
        to_status: ev.to,
        changed_by: userId,
        notes: ev.notes,
        changed_at: ev.at,
      });
    });
  }

  // Standalone bookings across all 5 service types & 4 statuses
  const standalone_bookings = [
    {
      id: idFor('booking', 'sb-flight-corp'),
      user_id: userId,
      client_id: clientIds.get('singhania'),
      title: 'Mumbai–London Business Class Flight (V. Singhania)',
      service_type: 'flight',
      status: 'confirmed',
      currency: 'INR',
      net_cost: 168000,
      markup_percentage: 8,
      share_token: includeShareTokens ? tokenFor('booking-share', 'sb-flight-corp') : null,
      share_enabled: includeShareTokens,
      booking_details: {
        airline: 'British Airways',
        flight_number: 'BA 138',
        departure_airport: 'BOM',
        arrival_airport: 'LHR',
        departure_time: '2026-12-20T02:15:00',
        arrival_time: '2026-12-20T07:10:00',
        class_of_service: 'Club World (Business)',
        passengers: 1,
        pnr_or_confirmation: 'BA882LQ',
        provider: 'Amadeus Corporate',
        tax_percentage: 5,
        paid_amount: 190512,
        notes: 'Aisle seat 4D confirmed; chauffeur lounge voucher issued.',
      },
      created_at: '2026-11-28T10:00:00Z',
      updated_at: '2026-11-29T12:00:00Z',
    },
    {
      id: idFor('booking', 'sb-hotel-kapoor'),
      user_id: userId,
      client_id: clientIds.get('kapoor'),
      title: 'Taj Mahal Palace Mumbai — Staycation Night',
      service_type: 'hotel',
      status: 'confirmed',
      currency: 'INR',
      net_cost: 28000,
      markup_percentage: 12,
      share_token: includeShareTokens ? tokenFor('booking-share', 'sb-hotel-kapoor') : null,
      share_enabled: includeShareTokens,
      booking_details: {
        hotel_name: 'The Taj Mahal Palace, Mumbai',
        check_in_date: '2026-12-10',
        check_out_date: '2026-12-11',
        room_type: 'Luxury Grande Sea View King',
        number_of_rooms: 1,
        guests: 2,
        pnr_or_confirmation: 'TAJ-MUM-7712',
        provider: 'IHCL Direct',
        tax_percentage: 12,
        paid_amount: 15000,
        notes: 'Anniversary cake setup requested.',
      },
      created_at: '2026-12-01T09:00:00Z',
      updated_at: '2026-12-01T15:00:00Z',
    },
    {
      id: idFor('booking', 'sb-cab-deshmukh'),
      user_id: userId,
      client_id: clientIds.get('deshmukh'),
      title: 'Pune to Mumbai T2 Airport Innova Transfer',
      service_type: 'cab',
      status: 'quoted',
      currency: 'INR',
      net_cost: 4200,
      markup_percentage: 15,
      share_token: includeShareTokens ? tokenFor('booking-share', 'sb-cab-deshmukh') : null,
      share_enabled: includeShareTokens,
      booking_details: {
        vehicle_type: 'Toyota Innova Crysta',
        pickup_location: 'Koregaon Park, Pune',
        dropoff_location: 'CSMIA Terminal 2, Mumbai',
        pickup_time: '2026-12-16T05:30:00',
        passengers: 4,
        driver_contact: '+91 98220 11904',
        provider: 'Savaari Fleet Partner',
        tax_percentage: 5,
        notes: 'Expressway toll & parking included.',
      },
      created_at: '2026-12-02T14:00:00Z',
      updated_at: '2026-12-02T14:00:00Z',
    },
    {
      id: idFor('booking', 'sb-train-iyer'),
      user_id: userId,
      client_id: clientIds.get('iyer'),
      title: 'Vande Bharat Express: Chennai → Mysuru',
      service_type: 'train',
      status: 'confirmed',
      currency: 'INR',
      net_cost: 3600,
      markup_percentage: 10,
      share_token: includeShareTokens ? tokenFor('booking-share', 'sb-train-iyer') : null,
      share_enabled: includeShareTokens,
      booking_details: {
        train_name_or_number: '20607 MAS-MYS Vande Bharat',
        departure_station: 'MGR Chennai Central (MAS)',
        arrival_station: 'Mysuru Junction (MYS)',
        departure_time: '2026-12-19T05:50:00',
        arrival_time: '2026-12-19T12:20:00',
        class_of_service: 'Executive Chair Car (EC)',
        passengers: 2,
        pnr_or_confirmation: '4428190412',
        provider: 'IRCTC Authorized Agent',
        tax_percentage: 5,
        paid_amount: 4158,
        notes: 'Lower aisle seats near coach entry requested.',
      },
      created_at: '2026-11-30T11:20:00Z',
      updated_at: '2026-12-01T08:00:00Z',
    },
    {
      id: idFor('booking', 'sb-bus-nair'),
      user_id: userId,
      client_id: clientIds.get('nair'),
      title: 'Bengaluru → Coorg Overnight Volvo Sleeper',
      service_type: 'bus',
      status: 'draft',
      currency: 'INR',
      net_cost: 1800,
      markup_percentage: 12,
      share_token: null,
      share_enabled: false,
      booking_details: {
        operator: 'Airavat Club Class (KSRTC)',
        departure_location: 'Majestic Bus Stand, Bengaluru',
        arrival_location: 'Madikeri, Coorg',
        departure_time: '2026-12-27T22:30:00',
        bus_type: 'Volvo Multi-Axle AC Sleeper',
        seat_numbers: 'U4',
        passengers: 1,
        notes: 'Hold pending confirmation.',
      },
      created_at: '2026-12-03T16:00:00Z',
      updated_at: '2026-12-03T16:00:00Z',
    },
    {
      id: idFor('booking', 'sb-hotel-bansal'),
      user_id: userId,
      client_id: clientIds.get('bansal'),
      title: 'Radisson Blu Shimla — Cancelled Winter Hold',
      service_type: 'hotel',
      status: 'cancelled',
      currency: 'INR',
      net_cost: 14000,
      markup_percentage: 10,
      share_token: null,
      share_enabled: false,
      booking_details: {
        hotel_name: 'Radisson Hotel Shimla',
        check_in_date: '2026-12-23',
        check_out_date: '2026-12-25',
        room_type: 'Superior Valley View',
        number_of_rooms: 1,
        guests: 4,
        notes: 'Released within free cancellation window.',
      },
      created_at: '2026-11-17T10:00:00Z',
      updated_at: '2026-11-29T10:00:00Z',
    },
  ];

  // Vendor enquiries across all 5 enquiry types
  const vendor_enquiries = [
    {
      id: idFor('vendor-enq', 've-swiss-hotel'),
      user_id: userId,
      client_id: clientIds.get('kapoor'),
      itinerary_id: itineraryIds.get('swiss-paris'),
      enquiry_type: 'hotel',
      vendor_email: 'groups@hotelbeds-europe.example.com',
      status: 'sent',
      sent_at: '2026-11-15T10:30:00Z',
      subject: 'Rate & Availability Request: Paris + Lucerne + Interlaken (Dec 18–24, 2026)',
      body: 'Dear Partner,\n\nPlease confirm availability and net B2B rates for 2 Adults (1 King Room, Honeymoon amenities) across Paris (2N), Lucerne (2N), and Interlaken (2N) from 18–24 Dec 2026.\n\nRegards,\nWanderLabs Travel Studio',
      payload: {
        destination: 'Paris, Lucerne, Interlaken',
        travelDates: '2026-12-18 to 2026-12-24',
        adults: '2',
        children: '0',
        infants: '0',
        specialRequests: 'Honeymoon decor & high-floor Eiffel/Lake view room',
        hotelName: 'Hotel Schweizerhof Luzern / Victoria-Jungfrau',
        roomType: 'Deluxe Lake View King',
        numberOfRooms: '1',
        mealPlan: 'CP',
      },
      created_at: '2026-11-15T09:45:00Z',
      updated_at: '2026-11-15T10:30:00Z',
    },
    {
      id: idFor('vendor-enq', 've-ladakh-transport'),
      user_id: userId,
      client_id: clientIds.get('nair'),
      itinerary_id: itineraryIds.get('leh-ladakh'),
      enquiry_type: 'transport',
      vendor_email: 'dispatch@ladakh4x4.example.com',
      status: 'sent',
      sent_at: '2026-11-25T14:00:00Z',
      subject: '4x4 Scorpio Charter with Oxygen Backup — Leh/Nubra/Pangong (Mar 14–19, 2027)',
      body: 'Hello Team,\n\nKindly lock 1x Mahindra Scorpio 4x4 with experienced snow-route driver and portable oxygen cylinder for solo photographer Mr. Siddharth Nair.\n\nRegards,\nWanderLabs Travel Studio',
      payload: {
        destination: 'Leh, Nubra Valley, Pangong Lake',
        travelDates: '2027-03-14 to 2027-03-19',
        adults: '1',
        children: '0',
        infants: '0',
        specialRequests: 'Portable oxygen cylinder & sunrise photography halts',
        vehicleType: 'Mahindra Scorpio 4x4 SUV',
        route: 'Leh → Sham → Nubra → Pangong → Leh',
        pickupLocation: 'Kushok Bakula Rimpochee Airport (IXL)',
      },
      created_at: '2026-11-25T13:15:00Z',
      updated_at: '2026-11-25T14:00:00Z',
    },
    {
      id: idFor('vendor-enq', 've-dubai-activities'),
      user_id: userId,
      client_id: clientIds.get('singhania'),
      itinerary_id: itineraryIds.get('dubai-incentive'),
      enquiry_type: 'activities',
      vendor_email: 'concierge@dubaiexperiences.example.com',
      status: 'draft',
      sent_at: null,
      subject: 'Private 65ft Yacht + Burj Khalifa SKY 148 VIP Allocation (Feb 2027)',
      body: 'Dear Dubai DMC,\n\nRequesting net quotes for 4 corporate executives: 3-hour private marina yacht with BBQ dinner and Level 148 Burj Khalifa sunset slots on Feb 5–6, 2027.',
      payload: {
        destination: 'Dubai',
        travelDates: '2027-02-05 to 2027-02-09',
        adults: '4',
        children: '0',
        infants: '0',
        specialRequests: 'Vegetarian & Jain meal options onboard yacht',
        activityName: 'Private 65ft Yacht Charter & Burj Khalifa Level 148',
      },
      created_at: '2026-12-02T16:00:00Z',
      updated_at: '2026-12-02T16:00:00Z',
    },
    {
      id: idFor('vendor-enq', 've-japan-visa'),
      user_id: userId,
      client_id: clientIds.get('verma'),
      itinerary_id: itineraryIds.get('japan-sakura'),
      enquiry_type: 'visa',
      vendor_email: 'visas@vfsassist.example.com',
      status: 'sent',
      sent_at: '2026-12-01T11:00:00Z',
      subject: 'Japan Tourist Sticker Visa Processing — 3 Pax (Verma Family)',
      body: 'Please advise current VFS Mumbai appointment lead time for 2 Adults + 1 Child travelling Mar 25, 2027.',
      payload: {
        destination: 'Japan',
        travelDates: '2027-03-25 to 2027-03-30',
        adults: '2',
        children: '1',
        infants: '0',
        specialRequests: 'Single-entry tourist visa with hotel & Shinkansen confirmations',
        destinationCountry: 'Japan',
        nationality: 'Indian',
      },
      created_at: '2026-12-01T10:30:00Z',
      updated_at: '2026-12-01T11:00:00Z',
    },
    {
      id: idFor('vendor-enq', 've-swiss-insurance'),
      user_id: userId,
      client_id: clientIds.get('kapoor'),
      itinerary_id: itineraryIds.get('swiss-paris'),
      enquiry_type: 'insurance',
      vendor_email: 'policies@tatatravelshield.example.com',
      status: 'sent',
      sent_at: '2026-11-20T09:15:00Z',
      subject: 'Schengen Compliant Travel Insurance ($50,000 Coverage) — 2 Adults',
      body: 'Issuance request for Schengen travel medical & trip delay policy covering Dec 18–25, 2026.',
      payload: {
        destination: 'France & Switzerland',
        travelDates: '2026-12-18 to 2026-12-25',
        adults: '2',
        children: '0',
        infants: '0',
        specialRequests: 'Include winter alpine cable-car coverage',
        coverageType: 'Comprehensive',
      },
      created_at: '2026-11-20T09:00:00Z',
      updated_at: '2026-11-20T09:15:00Z',
    },
  ];

  // Client Enquiry Forms, Responses & Client Portal Messages
  const formMaldivesId = idFor('enquiry-form', 'form-luxury-honeymoon');
  const formFamilyId = idFor('enquiry-form', 'form-family-2027');
  const formDraftId = idFor('enquiry-form', 'form-summer-europe');

  const client_enquiry_forms = [
    {
      id: formMaldivesId,
      user_id: userId,
      client_id: clientIds.get('malhotra'),
      title: 'Bespoke Honeymoon & Luxury Retreat Planner',
      description: 'Share your dream dates, resort style, and experiences so we can craft your personalised luxury proposal.',
      share_token: tokenFor('enquiry-form', 'form-luxury-honeymoon'),
      status: 'active',
      expires_at: '2027-06-30T23:59:59Z',
      created_at: '2026-11-18T10:00:00Z',
      updated_at: '2026-11-18T10:00:00Z',
    },
    {
      id: formFamilyId,
      user_id: userId,
      client_id: null,
      title: '2027 International & Domestic Family Holiday Brief',
      description: 'Tell us your preferred destinations, kids’ ages, meal preferences, and comfort pace.',
      share_token: tokenFor('enquiry-form', 'form-family-2027'),
      status: 'active',
      expires_at: '2027-09-30T23:59:59Z',
      created_at: '2026-11-20T09:00:00Z',
      updated_at: '2026-11-20T09:00:00Z',
    },
    {
      id: formDraftId,
      user_id: userId,
      client_id: null,
      title: 'Summer 2027 Europe Group Departure Interest',
      description: 'Draft intake form for upcoming Mediterranean & Swiss summer departures.',
      share_token: tokenFor('enquiry-form', 'form-summer-europe'),
      status: 'draft',
      expires_at: null,
      created_at: '2026-12-01T15:00:00Z',
      updated_at: '2026-12-01T15:00:00Z',
    },
  ];

  const respMaldivesId = idFor('enquiry-resp', 'resp-malhotra');
  const respJapanId = idFor('enquiry-resp', 'resp-verma');
  const respPendingId = idFor('enquiry-resp', 'resp-new-lead-1');
  const respViewedId = idFor('enquiry-resp', 'resp-new-lead-2');

  const maldivesToken = itineraryTokens.get('maldives-villa');
  const japanToken = itineraryTokens.get('japan-sakura');

  const client_enquiry_responses = [
    {
      id: respMaldivesId,
      form_id: formMaldivesId,
      client_id: clientIds.get('malhotra'),
      client_email: 'ananya.m@example.com',
      client_name: 'Ananya & Kabir Malhotra',
      status: 'converted',
      starting_location: 'Bengaluru',
      destinations: 'Maldives, South Ari Atoll',
      ending_location: 'Bengaluru',
      start_date: '2027-01-22',
      end_date: '2027-01-26',
      adult_pax: 2,
      child_pax: 0,
      infant_pax: 0,
      trip_type: 'romantic',
      travel_methods: ['Flight'],
      must_include: 'Overwater Pool Villa, Seaplane Transfer, Floating Breakfast',
      avoid: 'Long speedboat transfers',
      leisure_time: true,
      leisure_day: 3,
      travel_time_preference: 'prefer_morning_travel',
      budget: 390000,
      currency: 'INR',
      special_requests: 'Celebrating our 1st wedding anniversary! Would love a sunset dolphin cruise.',
      raw_payload: { anniversary: true, villaPreference: 'Sunset Overwater Pool Villa', meal_plan: 'AP' },
      workflow_status: 'itinerary_ready',
      agent_note: 'Hi Ananya & Kabir! Your LUX* South Ari Atoll proposal with seaplane transfers and floating breakfast is live in the Itinerary tab.',
      agent_note_updated_at: '2026-12-01T18:10:00Z',
      itinerary_share_url: maldivesToken ? `/invoice/${maldivesToken}` : null,
      converted_itinerary_id: itineraryIds.get('maldives-villa'),
      itinerary_visible_to_client: true,
      itinerary_last_pushed_at: '2026-12-01T18:10:00Z',
      submitted_at: '2026-11-23T14:20:00Z',
      viewed_at: '2026-11-23T16:00:00Z',
      converted_at: '2026-11-24T12:00:00Z',
    },
    {
      id: respJapanId,
      form_id: formFamilyId,
      client_id: clientIds.get('verma'),
      client_email: 'neha.verma@example.com',
      client_name: 'Neha & Arjun Verma',
      status: 'converted',
      starting_location: 'Mumbai',
      destinations: 'Tokyo, Hakone, Kyoto',
      ending_location: 'Mumbai',
      start_date: '2027-03-25',
      end_date: '2027-03-30',
      adult_pax: 2,
      child_pax: 1,
      infant_pax: 0,
      trip_type: 'cultural',
      travel_methods: ['Flight', 'Train', 'Cab'],
      must_include: 'Shinkansen, teamLab Planets, Mt. Fuji, Arashiyama',
      avoid: 'Overnight highway buses',
      leisure_time: true,
      leisure_day: 4,
      travel_time_preference: 'prefer_morning_travel',
      budget: 450000,
      currency: 'INR',
      special_requests: 'Travelling with our 9-year-old son; prefer central hotels near train stations.',
      raw_payload: { kidFriendly: true, shinkansenClass: 'Reserved Ordinary/Green', meal_plan: 'CP' },
      workflow_status: 'itinerary_ready',
      agent_note: 'Your 6-day Tokyo & Kyoto Spring Cherry Blossom itinerary is ready for review!',
      agent_note_updated_at: '2026-12-03T18:00:00Z',
      itinerary_share_url: japanToken ? `/invoice/${japanToken}` : null,
      converted_itinerary_id: itineraryIds.get('japan-sakura'),
      itinerary_visible_to_client: true,
      itinerary_last_pushed_at: '2026-12-03T18:00:00Z',
      submitted_at: '2026-11-24T09:10:00Z',
      viewed_at: '2026-11-24T11:00:00Z',
      converted_at: '2026-11-25T09:00:00Z',
    },
    {
      id: respPendingId,
      form_id: formFamilyId,
      client_id: null,
      client_email: 'priyanka.joshi@example.com',
      client_name: 'Priyanka & Aditya Joshi',
      status: 'pending',
      starting_location: 'Hyderabad',
      destinations: 'Vietnam — Hanoi, Ha Long Bay, Da Nang, Hoi An',
      ending_location: 'Hyderabad',
      start_date: '2027-02-18',
      end_date: '2027-02-25',
      adult_pax: 2,
      child_pax: 2,
      infant_pax: 0,
      trip_type: 'scenic',
      travel_methods: ['Flight', 'Cab'],
      must_include: 'Ha Long Bay Overnight Cruise, Ba Na Hills Golden Bridge, Hoi An Lanterns',
      avoid: 'Too many internal early morning flights',
      leisure_time: true,
      leisure_day: 6,
      travel_time_preference: 'avoid_night_travel',
      budget: 260000,
      currency: 'INR',
      special_requests: 'Need pure vegetarian / Indian restaurant suggestions in Hanoi and Da Nang.',
      raw_payload: { dietary: 'Vegetarian', meal_plan: 'CP' },
      workflow_status: 'submitted',
      agent_note: null,
      agent_note_updated_at: null,
      itinerary_share_url: null,
      converted_itinerary_id: null,
      itinerary_visible_to_client: false,
      itinerary_last_pushed_at: null,
      submitted_at: '2026-12-04T11:45:00Z',
      viewed_at: null,
      converted_at: null,
    },
    {
      id: respViewedId,
      form_id: formMaldivesId,
      client_id: null,
      client_email: 'ishaan.mehta@example.com',
      client_name: 'Ishaan Mehta & Tara Rao',
      status: 'viewed',
      starting_location: 'Mumbai',
      destinations: 'Seychelles — Mahé & Praslin',
      ending_location: 'Mumbai',
      start_date: '2027-03-04',
      end_date: '2027-03-10',
      adult_pax: 2,
      child_pax: 0,
      infant_pax: 0,
      trip_type: 'romantic',
      travel_methods: ['Flight', 'Cab'],
      must_include: 'Anse Lazio, Vallée de Mai, Catamaran Day Sail',
      avoid: 'Big chain resorts',
      leisure_time: true,
      leisure_day: 4,
      travel_time_preference: 'no_preference',
      budget: 420000,
      currency: 'INR',
      special_requests: 'Looking for boutique hillside villas overlooking the ocean.',
      raw_payload: { boutiqueOnly: true, meal_plan: 'MAP' },
      workflow_status: 'under_review',
      agent_note: 'Reviewing boutique villa options in Praslin & Mahé — quote coming shortly.',
      agent_note_updated_at: '2026-12-03T15:30:00Z',
      itinerary_share_url: null,
      converted_itinerary_id: null,
      itinerary_visible_to_client: false,
      itinerary_last_pushed_at: null,
      submitted_at: '2026-12-02T19:15:00Z',
      viewed_at: '2026-12-03T10:00:00Z',
      converted_at: null,
    },
  ];

  const client_messages = [
    {
      id: idFor('msg', 'm1'),
      response_id: respMaldivesId,
      sender_role: 'agent',
      sender_id: userId,
      body: 'Welcome Ananya & Kabir! I have put together your 5-day LUX* South Ari Atoll proposal with seaplane transfers and a Sunset Pool Water Villa. Let me know what you think!',
      is_read: true,
      created_at: '2026-12-01T18:12:00Z',
    },
    {
      id: idFor('msg', 'm2'),
      response_id: respMaldivesId,
      sender_role: 'client',
      sender_id: userId,
      body: 'Thank you! The villa looks gorgeous. Can we swap Day 4 sandbank picnic to a couples spa + sunset photography session instead?',
      is_read: false,
      created_at: '2026-12-02T10:40:00Z',
    },
    {
      id: idFor('msg', 'm3'),
      response_id: respJapanId,
      sender_role: 'agent',
      sender_id: userId,
      body: 'Hi Neha, your Tokyo–Mt. Fuji–Kyoto itinerary is ready! Notice we included reserved Shinkansen seats and a central Shinjuku hotel close to the station.',
      is_read: true,
      created_at: '2026-12-03T18:05:00Z',
    },
  ];

  const audit_logs = [
    {
      id: idFor('audit', 'a1'),
      user_id: userId,
      action_type: 'CLIENT_CREATED',
      description: 'Added VIP client Aarav & Meera Kapoor',
      entity_type: 'client',
      entity_id: clientIds.get('kapoor'),
      metadata: { source: 'mock_seed' },
      created_at: '2026-09-10T10:15:00Z',
    },
    {
      id: idFor('audit', 'a2'),
      user_id: userId,
      action_type: 'STATUS_CHANGE',
      description: 'Swiss Alps & Paris Honeymoon marked as Booked',
      entity_type: 'itinerary',
      entity_id: itineraryIds.get('swiss-paris'),
      metadata: { old_status: 'sent', new_status: 'booked' },
      created_at: '2026-11-18T12:00:00Z',
    },
    {
      id: idFor('audit', 'a3'),
      user_id: userId,
      action_type: 'PAYMENT_RECORDED',
      description: 'Recorded ₹2,00,000 advance deposit for Swiss Alps & Paris',
      entity_type: 'itinerary',
      entity_id: itineraryIds.get('swiss-paris'),
      metadata: { amount: 200000, currency: 'INR' },
      created_at: '2026-11-18T11:30:00Z',
    },
    {
      id: idFor('audit', 'a4'),
      user_id: userId,
      action_type: 'INVOICE_SHARED',
      description: 'Generated shareable client invoice for Kerala Family Tour',
      entity_type: 'itinerary',
      entity_id: itineraryIds.get('kerala-family'),
      metadata: { share_enabled: true },
      created_at: '2026-11-26T16:15:00Z',
    },
  ];

  const agency_settings = {
    user_id: userId,
    brand_name: 'WanderLabs Travel Studio',
    gst_number: '27AAACW8492K1Z5',
    bank_details: 'HDFC Bank • A/C: 50200048192011 • IFSC: HDFC0000240 • Branch: Bandra West, Mumbai',
    terms_conditions: STANDARD_TERMS,
    default_currency: 'INR',
    default_booking_currency: 'INR',
    default_commission_rate: 10,
    default_markup_type: 'percentage',
    default_markup_value: 15,
    default_tax_percentage: 5,
    default_hotel_check_in: '14:00',
    default_hotel_check_out: '11:00',
    default_hotel_star_rating: 4,
    default_cab_vehicle_type: 'Toyota Innova Crysta',
    default_bus_type: 'Volvo 9600 AC Semi-Sleeper',
    default_bus_reporting_time: '06:00 PM',
    default_bus_departure_time: '06:30 PM',
    default_meal_plan: 'CP',
    default_pdf_filename_template: '{title} - {client_name}',
  };

  return {
    clients,
    itineraries,
    trip_line_items,
    trip_payments,
    trip_expenses,
    itinerary_status_events,
    standalone_bookings,
    vendor_enquiries,
    client_enquiry_forms,
    client_enquiry_responses,
    client_messages,
    audit_logs,
    agency_settings,
    summary: {
      clientsCount: clients.length,
      itinerariesCount: itineraries.length,
      lineItemsCount: trip_line_items.length,
      paymentsCount: trip_payments.length,
      expensesCount: trip_expenses.length,
      statusEventsCount: itinerary_status_events.length,
      standaloneBookingsCount: standalone_bookings.length,
      vendorEnquiriesCount: vendor_enquiries.length,
      enquiryFormsCount: client_enquiry_forms.length,
      enquiryResponsesCount: client_enquiry_responses.length,
      clientMessagesCount: client_messages.length,
    },
  };
}

/**
 * Formats the mock dataset as a v1.2 BackupService-compatible JSON payload
 * (used by ImportBackupModal -> Upload Local JSON).
 */
export function buildBackupJsonPayload(userId = '00000000-0000-4000-a000-000000000000') {
  const dataset = generateE2EMockDataset({ userId, includeShareTokens: false });
  return {
    version: '1.2',
    timestamp: new Date().toISOString(),
    user_id: userId,
    data: {
      clients: dataset.clients,
      itineraries: dataset.itineraries,
      audit_logs: dataset.audit_logs,
      user_profiles: [],
      agency_settings: [dataset.agency_settings],
      trip_line_items: dataset.trip_line_items,
      trip_payments: dataset.trip_payments,
      trip_expenses: dataset.trip_expenses,
      standalone_bookings: dataset.standalone_bookings,
    },
  };
}
