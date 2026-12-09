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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: []
      }
      canteen_staff: {
        Row: {
          assigned_by: string | null
          canteen_id: string
          created_at: string
          id: string
          is_active: boolean
          staff_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          canteen_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          staff_role?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          canteen_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          staff_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "canteen_staff_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canteen_staff_canteen_id_fkey"
            columns: ["canteen_id"]
            isOneToOne: false
            referencedRelation: "canteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canteen_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      canteens: {
        Row: {
          closed_notice: string | null
          college_id: string
          counter_payments_enabled: boolean
          created_at: string
          description: string | null
          estimated_pickup_minutes: number
          id: string
          is_active: boolean
          is_open: boolean
          is_pilot: boolean
          location_label: string
          name: string
          online_payments_enabled: boolean
          operating_hours: string | null
          tagline: string
          token_prefix: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_notice?: string | null
          college_id: string
          counter_payments_enabled?: boolean
          created_at?: string
          description?: string | null
          estimated_pickup_minutes?: number
          id?: string
          is_active?: boolean
          is_open?: boolean
          is_pilot?: boolean
          location_label?: string
          name: string
          online_payments_enabled?: boolean
          operating_hours?: string | null
          tagline?: string
          token_prefix?: string
          updated_at?: string
        }
        Update: {
          closed_notice?: string | null
          college_id?: string
          counter_payments_enabled?: boolean
          created_at?: string
          description?: string | null
          estimated_pickup_minutes?: number
          id?: string
          is_active?: boolean
          is_open?: boolean
          is_pilot?: boolean
          location_label?: string
          name?: string
          online_payments_enabled?: boolean
          operating_hours?: string | null
          tagline?: string
          token_prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "canteens_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
        ]
      }
      colleges: {
        Row: {
          city: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          short_label: string
          slug: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          short_label: string
          slug: string
          state?: string
          updated_at?: string
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          short_label?: string
          slug?: string
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_push_tokens: {
        Row: {
          created_at: string
          expo_push_token: string
          id: string
          is_active: boolean
          platform: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expo_push_token: string
          id?: string
          is_active?: boolean
          platform: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expo_push_token?: string
          id?: string
          is_active?: boolean
          platform?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_categories: {
        Row: {
          canteen_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canteen_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          canteen_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_categories_canteen_id_fkey"
            columns: ["canteen_id"]
            isOneToOne: false
            referencedRelation: "canteens"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          canteen_id: string
          category: string
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_available: boolean
          is_popular: boolean
          is_veg: boolean
          name: string
          prep_time_minutes: number
          price_paise: number
          unavailable_reason: string | null
          updated_at: string
          visual_variant: string
        }
        ComputedFields: never
        Insert: {
          canteen_id: string
          category: string
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_available?: boolean
          is_popular?: boolean
          is_veg?: boolean
          name: string
          prep_time_minutes?: number
          price_paise: number
          unavailable_reason?: string | null
          updated_at?: string
          visual_variant?: string
        }
        Update: {
          canteen_id?: string
          category?: string
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_available?: boolean
          is_popular?: boolean
          is_veg?: boolean
          name?: string
          prep_time_minutes?: number
          price_paise?: number
          unavailable_reason?: string | null
          updated_at?: string
          visual_variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_canteen_id_fkey"
            columns: ["canteen_id"]
            isOneToOne: false
            referencedRelation: "canteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "menu_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          created_at: string
          general_announcements: boolean
          order_accepted: boolean
          order_cancelled_or_rejected: boolean
          order_completed: boolean
          order_placed: boolean
          order_preparing: boolean
          order_ready: boolean
          promotional_offers: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          general_announcements?: boolean
          order_accepted?: boolean
          order_cancelled_or_rejected?: boolean
          order_completed?: boolean
          order_placed?: boolean
          order_preparing?: boolean
          order_ready?: boolean
          promotional_offers?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          general_announcements?: boolean
          order_accepted?: boolean
          order_cancelled_or_rejected?: boolean
          order_completed?: boolean
          order_placed?: boolean
          order_preparing?: boolean
          order_ready?: boolean
          promotional_offers?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          action_route: string | null
          created_at: string
          dedup_key: string | null
          id: string
          is_read: boolean
          message: string
          read_at: string | null
          related_order_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_route?: string | null
          created_at?: string
          dedup_key?: string | null
          id?: string
          is_read?: boolean
          message: string
          read_at?: string | null
          related_order_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          action_route?: string | null
          created_at?: string
          dedup_key?: string | null
          id?: string
          is_read?: boolean
          message?: string
          read_at?: string | null
          related_order_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_related_order_id_fkey"
            columns: ["related_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          is_veg: boolean
          item_name: string
          line_total_paise: number
          menu_item_id: string | null
          order_id: string
          quantity: number
          unit_price_paise: number
          visual_variant: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_veg?: boolean
          item_name: string
          line_total_paise: number
          menu_item_id?: string | null
          order_id: string
          quantity: number
          unit_price_paise: number
          visual_variant?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_veg?: boolean
          item_name?: string
          line_total_paise?: number
          menu_item_id?: string | null
          order_id?: string
          quantity?: number
          unit_price_paise?: number
          visual_variant?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          accepted_at: string | null
          active_cf_order_id: string | null
          active_cf_payment_id: string | null
          active_payment_session_id: string | null
          active_razorpay_order_id: string | null
          active_razorpay_payment_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          canteen_id: string
          charges_paise: number
          college_id: string
          completed_at: string | null
          created_at: string
          customer_display_name: string
          estimated_pickup_minutes: number
          id: string
          idempotency_key: string
          order_number: string
          paid_at: string | null
          payment_gateway_notes: NonNullable<Json>
          payment_method: string
          payment_status: string
          pickup_token: string
          preparing_at: string | null
          ready_at: string | null
          refunded_at: string | null
          rejected_at: string | null
          rejection_reason: string | null
          status: string
          student_id: string | null
          subtotal_paise: number
          total_paise: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          active_cf_order_id?: string | null
          active_cf_payment_id?: string | null
          active_payment_session_id?: string | null
          active_razorpay_order_id?: string | null
          active_razorpay_payment_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          canteen_id: string
          charges_paise?: number
          college_id: string
          completed_at?: string | null
          created_at?: string
          customer_display_name?: string
          estimated_pickup_minutes?: number
          id?: string
          idempotency_key: string
          order_number: string
          paid_at?: string | null
          payment_gateway_notes?: NonNullable<Json>
          payment_method?: string
          payment_status?: string
          pickup_token: string
          preparing_at?: string | null
          ready_at?: string | null
          refunded_at?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          status?: string
          student_id?: string | null
          subtotal_paise: number
          total_paise: number
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          active_cf_order_id?: string | null
          active_cf_payment_id?: string | null
          active_payment_session_id?: string | null
          active_razorpay_order_id?: string | null
          active_razorpay_payment_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          canteen_id?: string
          charges_paise?: number
          college_id?: string
          completed_at?: string | null
          created_at?: string
          customer_display_name?: string
          estimated_pickup_minutes?: number
          id?: string
          idempotency_key?: string
          order_number?: string
          paid_at?: string | null
          payment_gateway_notes?: NonNullable<Json>
          payment_method?: string
          payment_status?: string
          pickup_token?: string
          preparing_at?: string | null
          ready_at?: string | null
          refunded_at?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          status?: string
          student_id?: string | null
          subtotal_paise?: number
          total_paise?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_canteen_id_fkey"
            columns: ["canteen_id"]
            isOneToOne: false
            referencedRelation: "canteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_attempts: {
        Row: {
          amount_paise: number
          attempt_number: number
          authorized_at: string | null
          canteen_id: string
          captured_at: string | null
          cf_order_id: string | null
          cf_payment_id: string | null
          created_at: string
          currency: string
          failed_at: string | null
          failure_code: string | null
          failure_reason: string | null
          gateway_environment: string | null
          id: string
          order_id: string
          payment_method_detail: string | null
          payment_session_id: string | null
          provider: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          refunded_at: string | null
          status: string
          student_id: string | null
          updated_at: string
          verified_via: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          attempt_number?: number
          authorized_at?: string | null
          canteen_id: string
          captured_at?: string | null
          cf_order_id?: string | null
          cf_payment_id?: string | null
          created_at?: string
          currency?: string
          failed_at?: string | null
          failure_code?: string | null
          failure_reason?: string | null
          gateway_environment?: string | null
          id?: string
          order_id: string
          payment_method_detail?: string | null
          payment_session_id?: string | null
          provider?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          refunded_at?: string | null
          status?: string
          student_id?: string | null
          updated_at?: string
          verified_via?: string | null
        }
        Update: {
          amount_paise?: number
          attempt_number?: number
          authorized_at?: string | null
          canteen_id?: string
          captured_at?: string | null
          cf_order_id?: string | null
          cf_payment_id?: string | null
          created_at?: string
          currency?: string
          failed_at?: string | null
          failure_code?: string | null
          failure_reason?: string | null
          gateway_environment?: string | null
          id?: string
          order_id?: string
          payment_method_detail?: string | null
          payment_session_id?: string | null
          provider?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          refunded_at?: string | null
          status?: string
          student_id?: string | null
          updated_at?: string
          verified_via?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_attempts_canteen_id_fkey"
            columns: ["canteen_id"]
            isOneToOne: false
            referencedRelation: "canteens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_webhook_events: {
        Row: {
          cf_order_id: string | null
          cf_payment_id: string | null
          created_at: string
          event_id: string
          event_type: string
          id: string
          order_id: string | null
          payload: NonNullable<Json>
          payload_hash: string
          processed_at: string | null
          processing_note: string | null
          processing_status: string
          provider: string
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
        }
        ComputedFields: never
        Insert: {
          cf_order_id?: string | null
          cf_payment_id?: string | null
          created_at?: string
          event_id: string
          event_type: string
          id?: string
          order_id?: string | null
          payload?: NonNullable<Json>
          payload_hash: string
          processed_at?: string | null
          processing_note?: string | null
          processing_status?: string
          provider?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
        }
        Update: {
          cf_order_id?: string | null
          cf_payment_id?: string | null
          created_at?: string
          event_id?: string
          event_type?: string
          id?: string
          order_id?: string | null
          payload?: NonNullable<Json>
          payload_hash?: string
          processed_at?: string | null
          processing_note?: string | null
          processing_status?: string
          provider?: string
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_webhook_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_color_id: string
          created_at: string
          deleted_at: string | null
          display_name: string
          email: string | null
          id: string
          is_deleted: boolean
          phone_number: string | null
          role: string
          selected_college_id: string | null
          updated_at: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          avatar_color_id?: string
          created_at?: string
          deleted_at?: string | null
          display_name: string
          email?: string | null
          id: string
          is_deleted?: boolean
          phone_number?: string | null
          role?: string
          selected_college_id?: string | null
          updated_at?: string
          verification_status?: string
        }
        Update: {
          avatar_color_id?: string
          created_at?: string
          deleted_at?: string | null
          display_name?: string
          email?: string | null
          id?: string
          is_deleted?: boolean
          phone_number?: string | null
          role?: string
          selected_college_id?: string | null
          updated_at?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_selected_college_id_fkey"
            columns: ["selected_college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_events: {
        Row: {
          college_name: string | null
          created_at: string
          display_name: string
          email: string | null
          email_dispatch_status: string
          id: string
          notification_channel: string
          reviewed_at: string | null
          reviewed_by_admin: boolean
          selected_college_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          college_name?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          email_dispatch_status?: string
          id?: string
          notification_channel?: string
          reviewed_at?: string | null
          reviewed_by_admin?: boolean
          selected_college_id?: string | null
          user_id?: string | null
        }
        Update: {
          college_name?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          email_dispatch_status?: string
          id?: string
          notification_channel?: string
          reviewed_at?: string | null
          reviewed_by_admin?: boolean
          selected_college_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registration_events_selected_college_id_fkey"
            columns: ["selected_college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _create_validated_order: {
        Args: {
          p_canteen_id: string
          p_idempotency_key: string
          p_items: Json
          p_payment_method: string
          p_student_id: string
        }
        Returns: Json
      }
      create_online_checkout_order: {
        Args: {
          p_canteen_id: string
          p_idempotency_key?: string
          p_items: Json
          p_student_id: string
        }
        Returns: Json
      }
      current_user_role: { Args: Record<PropertyKey, never>; Returns: string }
      finalize_cashfree_payment_capture: {
        Args: {
          p_amount_paise: number
          p_cf_order_id: string
          p_cf_payment_id: string
          p_order_id: string
          p_payment_method_detail?: string
          p_verified_via?: string
        }
        Returns: Json
      }
      finalize_razorpay_payment_capture: {
        Args: {
          p_amount_paise: number
          p_order_id: string
          p_payment_method_detail?: string
          p_razorpay_order_id: string
          p_razorpay_payment_id: string
          p_razorpay_signature?: string
          p_verified_via?: string
        }
        Returns: Json
      }
      generate_pickup_token: { Args: { p_prefix: string }; Returns: string }
      insert_order_notification_if_enabled: {
        Args: {
          p_canteen_name: string
          p_order_id: string
          p_order_number: string
          p_pickup_token: string
          p_reason?: string
          p_status: string
          p_user_id: string
        }
        Returns: undefined
      }
      is_canteen_staff_for: { Args: { p_canteen_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_counter_payment_collected: {
        Args: { p_order_id: string }
        Returns: {
          accepted_at: string | null
          active_cf_order_id: string | null
          active_cf_payment_id: string | null
          active_payment_session_id: string | null
          active_razorpay_order_id: string | null
          active_razorpay_payment_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          canteen_id: string
          charges_paise: number
          college_id: string
          completed_at: string | null
          created_at: string
          customer_display_name: string
          estimated_pickup_minutes: number
          id: string
          idempotency_key: string
          order_number: string
          paid_at: string | null
          payment_gateway_notes: NonNullable<Json>
          payment_method: string
          payment_status: string
          pickup_token: string
          preparing_at: string | null
          ready_at: string | null
          refunded_at: string | null
          rejected_at: string | null
          rejection_reason: string | null
          status: string
          student_id: string | null
          subtotal_paise: number
          total_paise: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      place_order: {
        Args: {
          p_canteen_id: string
          p_idempotency_key?: string
          p_items: Json
          p_payment_method?: string
        }
        Returns: Json
      }
      record_cashfree_payment_state: {
        Args: {
          p_cf_order_id: string
          p_cf_payment_id?: string
          p_failure_code?: string
          p_failure_reason?: string
          p_order_id: string
          p_payment_method_detail?: string
          p_target_payment_status: string
          p_verified_via?: string
        }
        Returns: Json
      }
      record_razorpay_payment_state: {
        Args: {
          p_failure_code?: string
          p_failure_reason?: string
          p_order_id: string
          p_payment_method_detail?: string
          p_razorpay_order_id: string
          p_razorpay_payment_id?: string
          p_target_payment_status: string
          p_verified_via?: string
        }
        Returns: Json
      }
      transition_order_status: {
        Args: {
          p_mark_payment_collected?: boolean
          p_order_id: string
          p_reason?: string
          p_target_status: string
        }
        Returns: {
          accepted_at: string | null
          active_cf_order_id: string | null
          active_cf_payment_id: string | null
          active_payment_session_id: string | null
          active_razorpay_order_id: string | null
          active_razorpay_payment_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          canteen_id: string
          charges_paise: number
          college_id: string
          completed_at: string | null
          created_at: string
          customer_display_name: string
          estimated_pickup_minutes: number
          id: string
          idempotency_key: string
          order_number: string
          paid_at: string | null
          payment_gateway_notes: NonNullable<Json>
          payment_method: string
          payment_status: string
          pickup_token: string
          preparing_at: string | null
          ready_at: string | null
          refunded_at: string | null
          rejected_at: string | null
          rejection_reason: string | null
          status: string
          student_id: string | null
          subtotal_paise: number
          total_paise: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
