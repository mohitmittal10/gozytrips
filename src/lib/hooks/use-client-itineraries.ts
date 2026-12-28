"use client";

import { useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import type { TravelItineraryOutput } from "@/ai/flows/generate-travel-itinerary";
import {
  normalizeItineraryStatus,
  syncLeadWorkflowStatusFromItinerary,
} from "@/services/itinerary";

// Need to duplicate part of SavedItinerary since it's not exported globally
export interface ClientItinerary {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  starting_location: string;
  ending_location: string | null;
  start_date: string;
  end_date: string;
  budget: number | null;
  client_id: string | null;
  status: string;
  selected_theme: string | null;
  show_timestamps?: boolean;
  itinerary_data: TravelItineraryOutput;
  created_at: string;
  updated_at: string;
}

export function useClientItineraries(clientId: string) {
  const [itineraries, setItineraries] = useState<ClientItinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const supabase = createClient();

  const fetchClientItineraries = useCallback(async () => {
    if (!user || !clientId) {
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase
        .from('itineraries')
        .select('id, user_id, title, description, starting_location, ending_location, start_date, end_date, budget, client_id, status, selected_theme, show_timestamps, itinerary_data, created_at, updated_at')
        .eq('user_id', user.id)
        .eq('client_id', clientId)
        .order('updated_at', { ascending: false })
        .limit(200);

      if (error) throw error;
      
      setItineraries(data as ClientItinerary[]);
    } catch (err: any) {
      console.error("Error fetching client itineraries:", err);
      setError(err?.message || "Failed to fetch itineraries");
    } finally {
      setLoading(false);
    }
  }, [user, clientId, supabase]);

  const updateItineraryData = async (
    itineraryId: string, 
    updates: {
      itinerary_data: TravelItineraryOutput;
      status?: string;
      selected_theme?: string;
      title?: string;
      start_date?: string;
      end_date?: string;
      [key: string]: any;
    }
  ) => {
    if (!user) throw new Error("Must be logged in to update");
    
    setError(null);
    try {
      const { itinerary_data, status, selected_theme, title, start_date, end_date, ...rest } = updates;
      
      const payload: any = {
        itinerary_data,
        updated_at: new Date().toISOString(),
        ...rest
      };
      
      if (status) payload.status = normalizeItineraryStatus(status);
      if (selected_theme) payload.selected_theme = selected_theme;
      if (title) payload.title = title;
      if (start_date) payload.start_date = start_date;
      if (end_date) payload.end_date = end_date;
      
      const { data, error } = await supabase
        .from('itineraries')
        .update(payload)
        .eq('id', itineraryId)
        .eq('user_id', user.id)
        .select()
        .single();

      if (error) throw error;

      if (payload.status) {
        await syncLeadWorkflowStatusFromItinerary(itineraryId, payload.status, supabase);
      }
      
      const updatedItin = data as ClientItinerary;
      setItineraries(prev => prev.map(i => i.id === itineraryId ? updatedItin : i));
      return updatedItin;
    } catch (err: any) {
      console.error("Error updating itinerary:", err);
      const msg = err?.message || "Failed to update itinerary";
      setError(msg);
      throw new Error(msg);
    }
  };

  return {
    itineraries,
    loading,
    error,
    fetchClientItineraries,
    updateItineraryData
  };
}

