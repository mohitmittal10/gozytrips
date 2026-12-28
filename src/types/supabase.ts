export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agency_settings: {
        Row: {
          agent_signature: string | null
          bank_details: string | null
          brand_name: string | null
          created_at: string
          default_booking_currency: string | null
          default_bus_departure_time: string | null
          default_bus_reporting_time: string | null
          default_bus_type: string | null
          default_cab_vehicle_type: string | null
          default_commission_rate: number | null
          default_currency: string | null
          default_hotel_check_in: string | null
          default_hotel_check_out: string | null
          default_hotel_star_rating: number | null
          default_markup_type: string | null
          default_markup_value: number | null
          default_meal_plan: string | null
          default_pdf_filename_template: string | null
          default_tax_percentage: number | null
          email_body_limit: number | null
          email_subject_limit: number | null
          gst_number: string | null
          id: string
          logo_url: string | null
          terms_conditions: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_signature?: string | null
          bank_details?: string | null
          brand_name?: string | null
          created_at?: string
          default_booking_currency?: string | null
          default_bus_departure_time?: string | null
          default_bus_reporting_time?: string | null
          default_bus_type?: string | null
          default_cab_vehicle_type?: string | null
          default_commission_rate?: number | null
          default_currency?: string | null
          default_hotel_check_in?: string | null
          default_hotel_check_out?: string | null
          default_hotel_star_rating?: number | null
          default_markup_type?: string | null
          default_markup_value?: number | null
          default_meal_plan?: string | null
          default_pdf_filename_template?: string | null
          default_tax_percentage?: number | null
          email_body_limit?: number | null
          email_subject_limit?: number | null
          gst_number?: string | null
          id?: string
          logo_url?: string | null
          terms_conditions?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_signature?: string | null
          bank_details?: string | null
          brand_name?: string | null
          created_at?: string
          default_booking_currency?: string | null
          default_bus_departure_time?: string | null
          default_bus_reporting_time?: string | null
          default_bus_type?: string | null
          default_cab_vehicle_type?: string | null
          default_commission_rate?: number | null
          default_currency?: string | null
          default_hotel_check_in?: string | null
          default_hotel_check_out?: string | null
          default_hotel_star_rating?: number | null
          default_markup_type?: string | null
          default_markup_value?: number | null
          default_meal_plan?: string | null
          default_pdf_filename_template?: string | null
          default_tax_percentage?: number | null
          email_body_limit?: number | null
          email_subject_limit?: number | null
          gst_number?: string | null
          id?: string
          logo_url?: string | null
          terms_conditions?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action_type: string
          created_at: string
          description: string
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          metadata: Json | null
          user_id: string
        }
        Insert: {
          action_type: string
          created_at?: string
          description: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          user_id: string
        }
        Update: {
          action_type?: string
          created_at?: string
          description?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          tags: string[] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      itineraries: {
        Row: {
          adult_pax: number | null
          avoid: string | null
          budget: number | null
          child_pax: number | null
          client_id: string | null
          client_price: number | null
          commission_amount: number | null
          commission_rate: number | null
          costing_type: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          destinations: string | null
          draft_source_itinerary_id: string | null
          end_date: string
          end_time: string | null
          ending_location: string | null
          expected_value: number | null
          generation_preferences: Json | null
          id: string
          infant_pax: number | null
          is_favourite: boolean | null
          itinerary_data: Json
          last_activity_at: string
          loss_reason: string | null
          markup_type: string | null
          markup_value: number | null
          must_include: string | null
          optimization_count: number
          pdf_overrides: Json | null
          selected_theme: string | null
          share_enabled: boolean | null
          share_token: string | null
          show_prices: boolean
          show_timestamps: boolean
          start_date: string
          start_time: string | null
          starting_location: string
          status: string
          tax_percentage: number | null
          title: string
          trip_id: string | null
          updated_at: string | null
          updated_financial_at: string | null
          user_id: string
          walking_distance: number | null
        }
        Insert: {
          adult_pax?: number | null
          avoid?: string | null
          budget?: number | null
          child_pax?: number | null
          client_id?: string | null
          client_price?: number | null
          commission_amount?: number | null
          commission_rate?: number | null
          costing_type?: string | null
          created_at?: string | null
          currency?: string | null
          description?: string | null
          destinations?: string | null
          draft_source_itinerary_id?: string | null
          end_date: string
          end_time?: string | null
          ending_location?: string | null
          expected_value?: number | null
          generation_preferences?: Json | null
          id?: string
          infant_pax?: number | null
          is_favourite?: boolean | null
          itinerary_data: Json
          last_activity_at?: string
          loss_reason?: string | null
          markup_type?: string | null
          markup_value?: number | null
          must_include?: string | null
          optimization_count?: number
          pdf_overrides?: Json | null
          selected_theme?: string | null
          share_enabled?: boolean | null
          share_token?: string | null
          show_prices?: boolean
          show_timestamps?: boolean
          start_date: string
          start_time?: string | null
          starting_location: string
          status?: string
          tax_percentage?: number | null
          title: string
          trip_id?: string | null
          updated_at?: string | null
          updated_financial_at?: string | null
          user_id: string
          walking_distance?: number | null
        }
        Update: {
          adult_pax?: number | null
          avoid?: string | null
          budget?: number | null
          child_pax?: number | null
          client_id?: string | null
          client_price?: number | null
          commission_amount?: number | null
          commission_rate?: number | null
          costing_type?: string | null
          created_at?: string | null
          currency?: string | null
          description?: string | null
          destinations?: string | null
          draft_source_itinerary_id?: string | null
          end_date?: string
          end_time?: string | null
          ending_location?: string | null
          expected_value?: number | null
          generation_preferences?: Json | null
          id?: string
          infant_pax?: number | null
          is_favourite?: boolean | null
          itinerary_data?: Json
          last_activity_at?: string
          loss_reason?: string | null
          markup_type?: string | null
          markup_value?: number | null
          must_include?: string | null
          optimization_count?: number
          pdf_overrides?: Json | null
          selected_theme?: string | null
          share_enabled?: boolean | null
          share_token?: string | null
          show_prices?: boolean
          show_timestamps?: boolean
          start_date?: string
          start_time?: string | null
          starting_location?: string
          status?: string
          tax_percentage?: number | null
          title?: string
          trip_id?: string | null
          updated_at?: string | null
          updated_financial_at?: string | null
          user_id?: string
          walking_distance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "itineraries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itineraries_draft_source_itinerary_id_fkey"
            columns: ["draft_source_itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_status_events: {
        Row: {
          changed_at: string | null
          changed_by: string | null
          from_status: string | null
          id: string
          itinerary_id: string
          notes: string | null
          to_status: string
          user_id: string
        }
        Insert: {
          changed_at?: string | null
          changed_by?: string | null
          from_status?: string | null
          id?: string
          itinerary_id: string
          notes?: string | null
          to_status: string
          user_id: string
        }
        Update: {
          changed_at?: string | null
          changed_by?: string | null
          from_status?: string | null
          id?: string
          itinerary_id?: string
          notes?: string | null
          to_status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_status_events_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_options: {
        Row: {
          id: string
          is_active: boolean | null
          label: string
          metadata: Json | null
          scope: string
          sort_order: number | null
          updated_at: string | null
          user_id: string | null
          value: string
        }
        Insert: {
          id?: string
          is_active?: boolean | null
          label: string
          metadata?: Json | null
          scope: string
          sort_order?: number | null
          updated_at?: string | null
          user_id?: string | null
          value: string
        }
        Update: {
          id?: string
          is_active?: boolean | null
          label?: string
          metadata?: Json | null
          scope?: string
          sort_order?: number | null
          updated_at?: string | null
          user_id?: string | null
          value?: string
        }
        Relationships: []
      }
      standalone_bookings: {
        Row: {
          booking_details: Json
          client_id: string | null
          created_at: string | null
          currency: string | null
          id: string
          markup_percentage: number | null
          net_cost: number | null
          service_type: Database["public"]["Enums"]["booking_service_type"]
          share_enabled: boolean | null
          share_token: string | null
          status: Database["public"]["Enums"]["booking_status"] | null
          title: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          booking_details?: Json
          client_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          markup_percentage?: number | null
          net_cost?: number | null
          service_type: Database["public"]["Enums"]["booking_service_type"]
          share_enabled?: boolean | null
          share_token?: string | null
          status?: Database["public"]["Enums"]["booking_status"] | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          booking_details?: Json
          client_id?: string | null
          created_at?: string | null
          currency?: string | null
          id?: string
          markup_percentage?: number | null
          net_cost?: number | null
          service_type?: Database["public"]["Enums"]["booking_service_type"]
          share_enabled?: boolean | null
          share_token?: string | null
          status?: Database["public"]["Enums"]["booking_status"] | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standalone_bookings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          date: string
          description: string | null
          id: string
          is_paid: boolean
          itinerary_id: string
          updated_at: string
          vendor: string | null
        }
        Insert: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          is_paid?: boolean
          itinerary_id: string
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          is_paid?: boolean
          itinerary_id?: string
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_expenses_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_line_items: {
        Row: {
          category: string
          created_at: string
          currency: string
          id: string
          itinerary_id: string
          markup_percentage: number
          net_cost: number
          title: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          currency?: string
          id?: string
          itinerary_id: string
          markup_percentage?: number
          net_cost?: number
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          currency?: string
          id?: string
          itinerary_id?: string
          markup_percentage?: number
          net_cost?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_line_items_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_payments: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          itinerary_id: string
          method: string
          notes: string | null
          reference: string | null
          type: string
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          itinerary_id: string
          method?: string
          notes?: string | null
          reference?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          itinerary_id?: string
          method?: string
          notes?: string | null
          reference?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_payments_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      user_form_drafts: {
        Row: {
          data: Json
          form_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          data?: Json
          form_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          data?: Json
          form_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          backup_prompt_dismissed: boolean | null
          crm_deadline_range: string | null
          crm_filter_presets: Json | null
          crm_filters: Json | null
          crm_last_viewed_activity_at: string | null
          crm_sort: Json | null
          crm_visible_columns: Json | null
          default_pdf_theme: string | null
          my_trips_preferences: Json | null
          pdf_preview_zoom: number | null
          pending_import_backup: boolean | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          backup_prompt_dismissed?: boolean | null
          crm_deadline_range?: string | null
          crm_filter_presets?: Json | null
          crm_filters?: Json | null
          crm_last_viewed_activity_at?: string | null
          crm_sort?: Json | null
          crm_visible_columns?: Json | null
          default_pdf_theme?: string | null
          my_trips_preferences?: Json | null
          pdf_preview_zoom?: number | null
          pending_import_backup?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          backup_prompt_dismissed?: boolean | null
          crm_deadline_range?: string | null
          crm_filter_presets?: Json | null
          crm_filters?: Json | null
          crm_last_viewed_activity_at?: string | null
          crm_sort?: Json | null
          crm_visible_columns?: Json | null
          default_pdf_theme?: string | null
          my_trips_preferences?: Json | null
          pdf_preview_zoom?: number | null
          pending_import_backup?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          account_role: string
          avatar_url: string | null
          backup_frequency: string | null
          bio: string | null
          brand_color: string | null
          business_email: string | null
          business_phone: string | null
          company_name: string | null
          created_at: string | null
          email: string | null
          full_name: string | null
          google_drive_folder_id: string | null
          google_refresh_token: string | null
          id: string
          last_backup_date: string | null
          logo_url: string | null
          plan_type: Database["public"]["Enums"]["plan_tier"] | null
          updated_at: string | null
          website: string | null
        }
        Insert: {
          account_role?: string
          avatar_url?: string | null
          backup_frequency?: string | null
          bio?: string | null
          brand_color?: string | null
          business_email?: string | null
          business_phone?: string | null
          company_name?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          google_drive_folder_id?: string | null
          google_refresh_token?: string | null
          id: string
          last_backup_date?: string | null
          logo_url?: string | null
          plan_type?: Database["public"]["Enums"]["plan_tier"] | null
          updated_at?: string | null
          website?: string | null
        }
        Update: {
          account_role?: string
          avatar_url?: string | null
          backup_frequency?: string | null
          bio?: string | null
          brand_color?: string | null
          business_email?: string | null
          business_phone?: string | null
          company_name?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          google_drive_folder_id?: string | null
          google_refresh_token?: string | null
          id?: string
          last_backup_date?: string | null
          logo_url?: string | null
          plan_type?: Database["public"]["Enums"]["plan_tier"] | null
          updated_at?: string | null
          website?: string | null
        }
        Relationships: []
      }
      photo_archive: {
        Row: {
          id: string
          user_id: string | null
          url: string
          title: string | null
          destination: string | null
          search_term: string | null
          source: string
          is_bookmarked: boolean
          collection_id: string | null
          metadata: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          url: string
          title?: string | null
          destination?: string | null
          search_term?: string | null
          source?: string
          is_bookmarked?: boolean
          collection_id?: string | null
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          url?: string
          title?: string | null
          destination?: string | null
          search_term?: string | null
          source?: string
          is_bookmarked?: boolean
          collection_id?: string | null
          metadata?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      },
      photo_collections: {
        Row: {
          id: string
          user_id: string
          name: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          created_at?: string
        }
        Relationships: []
      },
      vendor_enquiries: {
        Row: {
          body: string | null
          client_id: string | null
          created_at: string
          enquiry_type: string
          id: string
          itinerary_id: string | null
          payload: Json
          sent_at: string | null
          status: string
          subject: string | null
          updated_at: string
          user_id: string
          vendor_email: string | null
        }
        Insert: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          enquiry_type: string
          id?: string
          itinerary_id?: string | null
          payload: Json
          sent_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_id: string
          vendor_email?: string | null
        }
        Update: {
          body?: string | null
          client_id?: string | null
          created_at?: string
          enquiry_type?: string
          id?: string
          itinerary_id?: string | null
          payload?: Json
          sent_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
          user_id?: string
          vendor_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_enquiries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_enquiries_itinerary_id_fkey"
            columns: ["itinerary_id"]
            isOneToOne: false
            referencedRelation: "itineraries"
            referencedColumns: ["id"]
          },
        ]
      }
      client_enquiry_forms: {
        Row: {
          client_id: string | null
          created_at: string
          description: string | null
          expires_at: string | null
          id: string
          share_token: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          client_id?: string | null
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          share_token?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          description?: string | null
          expires_at?: string | null
          id?: string
          share_token?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_enquiry_responses: {
        Row: {
          adult_pax: number
          agent_note: string | null
          agent_note_updated_at: string | null
          avoid: string | null
          budget: number | null
          child_pax: number
          client_email: string
          client_id: string | null
          client_name: string | null
          client_user_id: string | null
          converted_itinerary_id: string | null
          currency: string
          destinations: string
          end_date: string
          ending_location: string | null
          form_id: string
          id: string
          infant_pax: number
          itinerary_last_pushed_at: string | null
          itinerary_share_url: string | null
          itinerary_visible_to_client: boolean
          leisure_day: number | null
          leisure_time: boolean
          meal_plan: string | null
          must_include: string | null
          raw_payload: Json
          special_requests: string | null
          start_date: string
          starting_location: string
          status: string
          submitted_at: string
          travel_methods: string[]
          travel_time_preference: string
          trip_type: string | null
          viewed_at: string | null
          workflow_status: string
        }
        Insert: {
          adult_pax?: number
          agent_note?: string | null
          agent_note_updated_at?: string | null
          avoid?: string | null
          budget?: number | null
          child_pax?: number
          client_email: string
          client_id?: string | null
          client_name?: string | null
          client_user_id?: string | null
          converted_itinerary_id?: string | null
          currency?: string
          destinations: string
          end_date: string
          ending_location?: string | null
          form_id: string
          id?: string
          infant_pax?: number
          itinerary_last_pushed_at?: string | null
          itinerary_share_url?: string | null
          itinerary_visible_to_client?: boolean
          leisure_day?: number | null
          leisure_time?: boolean
          meal_plan?: string | null
          must_include?: string | null
          raw_payload?: Json
          special_requests?: string | null
          start_date: string
          starting_location: string
          status?: string
          submitted_at?: string
          travel_methods?: string[]
          travel_time_preference?: string
          trip_type?: string | null
          viewed_at?: string | null
          workflow_status?: string
        }
        Update: {
          adult_pax?: number
          agent_note?: string | null
          agent_note_updated_at?: string | null
          avoid?: string | null
          budget?: number | null
          child_pax?: number
          client_email?: string
          client_id?: string | null
          client_name?: string | null
          client_user_id?: string | null
          converted_itinerary_id?: string | null
          currency?: string
          destinations?: string
          end_date?: string
          ending_location?: string | null
          form_id?: string
          id?: string
          infant_pax?: number
          itinerary_last_pushed_at?: string | null
          itinerary_share_url?: string | null
          itinerary_visible_to_client?: boolean
          leisure_day?: number | null
          leisure_time?: boolean
          meal_plan?: string | null
          must_include?: string | null
          raw_payload?: Json
          special_requests?: string | null
          start_date?: string
          starting_location?: string
          status?: string
          submitted_at?: string
          travel_methods?: string[]
          travel_time_preference?: string
          trip_type?: string | null
          viewed_at?: string | null
          workflow_status?: string
        }
        Relationships: []
      }
      client_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          is_read: boolean
          response_id: string
          sender_id: string
          sender_role: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_read?: boolean
          response_id: string
          sender_id: string
          sender_role: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_read?: boolean
          response_id?: string
          sender_id?: string
          sender_role?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          action: string
          call_count: number
          id: string
          updated_at: string
          user_id: string
          window_start: string
        }
        Insert: {
          action: string
          call_count?: number
          id?: string
          updated_at?: string
          user_id: string
          window_start: string
        }
        Update: {
          action?: string
          call_count?: number
          id?: string
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      razorpay_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          payload_created_at: number | null
          processed_at: string
          subscription_id: string | null
        }
        Insert: {
          event_id: string
          event_type: string
          payload_created_at?: number | null
          processed_at?: string
          subscription_id?: string | null
        }
        Update: {
          event_id?: string
          event_type?: string
          payload_created_at?: number | null
          processed_at?: string
          subscription_id?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          last_event_created_at: number | null
          plan_type: Database["public"]["Enums"]["plan_tier"]
          razorpay_customer_id: string | null
          razorpay_subscription_id: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string | null
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          last_event_created_at?: number | null
          plan_type?: Database["public"]["Enums"]["plan_tier"]
          razorpay_customer_id?: string | null
          razorpay_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          last_event_created_at?: number | null
          plan_type?: Database["public"]["Enums"]["plan_tier"]
          razorpay_customer_id?: string | null
          razorpay_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      wikimedia_image_candidates: {
        Row: {
          attribution_text: string | null
          candidate_id: string
          categories: string[]
          commons_file_title: string
          commons_page_id: number
          commons_page_url: string
          created_at: string
          creator: string | null
          description: string | null
          distance_metres: number | null
          duplicate_group_id: string | null
          file_size: number | null
          height: number
          last_checked_at: string
          latitude: number | null
          licence_family: string | null
          licence_name: string | null
          licence_url: string | null
          longitude: number | null
          mime_type: string
          object_name: string | null
          perceptual_hash: string | null
          quality_metrics: Json | null
          revision_timestamp: string | null
          sha1: string | null
          source_url: string
          thumbnail_url: string | null
          updated_at: string
          url_verified: boolean
          width: number
        }
        Insert: {
          attribution_text?: string | null
          candidate_id?: string
          categories?: string[]
          commons_file_title: string
          commons_page_id: number
          commons_page_url: string
          created_at?: string
          creator?: string | null
          description?: string | null
          distance_metres?: number | null
          duplicate_group_id?: string | null
          file_size?: number | null
          height?: number
          last_checked_at?: string
          latitude?: number | null
          licence_family?: string | null
          licence_name?: string | null
          licence_url?: string | null
          longitude?: number | null
          mime_type?: string
          object_name?: string | null
          perceptual_hash?: string | null
          quality_metrics?: Json | null
          revision_timestamp?: string | null
          sha1?: string | null
          source_url: string
          thumbnail_url?: string | null
          updated_at?: string
          url_verified?: boolean
          width?: number
        }
        Update: {
          attribution_text?: string | null
          candidate_id?: string
          categories?: string[]
          commons_file_title?: string
          commons_page_id?: number
          commons_page_url?: string
          created_at?: string
          creator?: string | null
          description?: string | null
          distance_metres?: number | null
          duplicate_group_id?: string | null
          file_size?: number | null
          height?: number
          last_checked_at?: string
          latitude?: number | null
          licence_family?: string | null
          licence_name?: string | null
          licence_url?: string | null
          longitude?: number | null
          mime_type?: string
          object_name?: string | null
          perceptual_hash?: string | null
          quality_metrics?: Json | null
          revision_timestamp?: string | null
          sha1?: string | null
          source_url?: string
          thumbnail_url?: string | null
          updated_at?: string
          url_verified?: boolean
          width?: number
        }
        Relationships: []
      }
      wikimedia_image_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          job_id: string
          last_error: string | null
          locked_at: string | null
          max_attempts: number
          request_payload: Json
          result_payload: Json | null
          scheduled_for: string
          status: string
          stop_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          job_id?: string
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          request_payload: Json
          result_payload?: Json | null
          scheduled_for?: string
          status?: string
          stop_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          job_id?: string
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          request_payload?: Json
          result_payload?: Json | null
          scheduled_for?: string
          status?: string
          stop_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      wikimedia_image_rankings: {
        Row: {
          aspect_ratio_score: number
          candidate_id: string
          category_score: number
          confidence_level: string
          context_score: number
          entity_score: number
          geographic_score: number
          metadata_score: number
          ranking_algorithm_version: string
          ranking_id: string
          ranking_reasons: string[]
          ranking_timestamp: string
          search_id: string
          technical_quality_score: number
          total_score: number
          warnings: string[]
        }
        Insert: {
          aspect_ratio_score?: number
          candidate_id: string
          category_score?: number
          confidence_level: string
          context_score?: number
          entity_score?: number
          geographic_score?: number
          metadata_score?: number
          ranking_algorithm_version?: string
          ranking_id?: string
          ranking_reasons?: string[]
          ranking_timestamp?: string
          search_id: string
          technical_quality_score?: number
          total_score?: number
          warnings?: string[]
        }
        Update: {
          aspect_ratio_score?: number
          candidate_id?: string
          category_score?: number
          confidence_level?: string
          context_score?: number
          entity_score?: number
          geographic_score?: number
          metadata_score?: number
          ranking_algorithm_version?: string
          ranking_id?: string
          ranking_reasons?: string[]
          ranking_timestamp?: string
          search_id?: string
          technical_quality_score?: number
          total_score?: number
          warnings?: string[]
        }
        Relationships: []
      }
      wikimedia_image_searches: {
        Row: {
          canonical_entity: string
          created_at: string
          expires_at: string
          location: string
          query_version: string
          ranking_algorithm_version: string
          result_payload: Json
          search_id: string
          search_status: string
          search_timestamp: string
          stop_id: string
        }
        Insert: {
          canonical_entity: string
          created_at?: string
          expires_at: string
          location?: string
          query_version?: string
          ranking_algorithm_version?: string
          result_payload?: Json
          search_id?: string
          search_status?: string
          search_timestamp?: string
          stop_id: string
        }
        Update: {
          canonical_entity?: string
          created_at?: string
          expires_at?: string
          location?: string
          query_version?: string
          ranking_algorithm_version?: string
          result_payload?: Json
          search_id?: string
          search_status?: string
          search_timestamp?: string
          stop_id?: string
        }
        Relationships: []
      }
      selected_destination_images: {
        Row: {
          candidate_id: string | null
          canonical_entity: string
          created_at: string
          destination_or_stop_id: string
          expires_at: string
          last_verified_at: string
          location: string
          ranking_version: string
          response_payload: Json
          search_id: string | null
          selection_status: string
          updated_at: string
        }
        Insert: {
          candidate_id?: string | null
          canonical_entity: string
          created_at?: string
          destination_or_stop_id: string
          expires_at: string
          last_verified_at?: string
          location?: string
          ranking_version?: string
          response_payload?: Json
          search_id?: string | null
          selection_status: string
          updated_at?: string
        }
        Update: {
          candidate_id?: string | null
          canonical_entity?: string
          created_at?: string
          destination_or_stop_id?: string
          expires_at?: string
          last_verified_at?: string
          location?: string
          ranking_version?: string
          response_payload?: Json
          search_id?: string | null
          selection_status?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_and_increment_rate_limit: {
        Args: {
          p_user_id: string
          p_action: string
          p_window_start: string
          p_max_calls: number
        }
        Returns: {
          allowed: boolean
          current_count: number
        }[]
      }
      delete_photo_collection_atomic: {
        Args: {
          target_collection_id: string
          target_user_id: string
        }
        Returns: undefined
      }
      generate_trip_id: { Args: never; Returns: string }
      get_user_bootstrap_data: {
        Args: { target_user_id: string }
        Returns: Json
      }
      replace_trip_line_items: {
        Args: {
          target_itinerary_id: string
          items: Json
        }
        Returns: undefined
      }
      update_itinerary_status_atomic: {
        Args: {
          target_trip_id: string
          target_user_id: string
          next_status: string
          next_workflow_status?: string | null
          old_status_fallback?: string
          event_notes?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      booking_service_type: "flight" | "cab" | "bus" | "train" | "hotel"
      booking_status: "draft" | "quoted" | "confirmed" | "cancelled"
      plan_tier: "starter" | "pro" | "agency"
      subscription_status: "active" | "past_due" | "cancelled" | "created" | "authenticated" | "halted" | "pending"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      booking_service_type: ["flight", "cab", "bus", "train", "hotel"],
      booking_status: ["draft", "quoted", "confirmed", "cancelled"],
      plan_tier: ["starter", "pro", "agency"],
      subscription_status: [
        "active",
        "past_due",
        "cancelled",
        "created",
        "authenticated",
        "halted",
        "pending",
      ],
    },
  },
} as const

