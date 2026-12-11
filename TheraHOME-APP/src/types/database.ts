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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      agent_approvals: {
        Row: {
          agent: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          evidence: NonNullable<Json>
          from_value: string
          id: string
          kind: string
          reason: string
          status: string
          target: string
          title: string
          to_value: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          evidence?: NonNullable<Json>
          from_value: string
          id: string
          kind: string
          reason: string
          status?: string
          target: string
          title: string
          to_value: string
        }
        Update: {
          agent?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          evidence?: NonNullable<Json>
          from_value?: string
          id?: string
          kind?: string
          reason?: string
          status?: string
          target?: string
          title?: string
          to_value?: string
        }
        Relationships: []
      }
      agent_metrics_campaigns: {
        Row: {
          campaign_id: string
          name: string
          orders: number
          revenue_vnd: number
          spend_vnd: number
          window_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          name: string
          orders: number
          revenue_vnd: number
          spend_vnd: number
          window_id: string
        }
        Update: {
          campaign_id?: string
          name?: string
          orders?: number
          revenue_vnd?: number
          spend_vnd?: number
          window_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_metrics_campaigns_window_id_fkey"
            columns: ["window_id"]
            isOneToOne: false
            referencedRelation: "agent_metrics_windows"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_metrics_days: {
        Row: {
          captured_at: string
          date: string
          messenger_orders: number
          spend_vnd: number
          web_orders: number
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          date: string
          messenger_orders: number
          spend_vnd: number
          web_orders: number
        }
        Update: {
          captured_at?: string
          date?: string
          messenger_orders?: number
          spend_vnd?: number
          web_orders?: number
        }
        Relationships: []
      }
      agent_metrics_windows: {
        Row: {
          avg_order_value_vnd: number
          by_product: NonNullable<Json>
          cancel_return_pct: number
          canceled: number
          captured_at: string
          combo_rate_pct: number
          delivered: number
          from_date: string
          id: string
          label: string
          messenger_orders: number
          messenger_revenue_vnd: number
          orders_created: number
          orders_valid: number
          returned: number
          revenue_vnd: number
          sort_order: number
          spend_vnd: number
          to_date: string
          untagged_orders: number
          web_orders: number
          web_revenue_vnd: number
          zalo_orders: number
          zalo_revenue_vnd: number
        }
        ComputedFields: never
        Insert: {
          avg_order_value_vnd: number
          by_product?: NonNullable<Json>
          cancel_return_pct: number
          canceled: number
          captured_at?: string
          combo_rate_pct: number
          delivered: number
          from_date: string
          id: string
          label: string
          messenger_orders: number
          messenger_revenue_vnd: number
          orders_created: number
          orders_valid: number
          returned: number
          revenue_vnd: number
          sort_order: number
          spend_vnd: number
          to_date: string
          untagged_orders: number
          web_orders: number
          web_revenue_vnd: number
          zalo_orders: number
          zalo_revenue_vnd: number
        }
        Update: {
          avg_order_value_vnd?: number
          by_product?: NonNullable<Json>
          cancel_return_pct?: number
          canceled?: number
          captured_at?: string
          combo_rate_pct?: number
          delivered?: number
          from_date?: string
          id?: string
          label?: string
          messenger_orders?: number
          messenger_revenue_vnd?: number
          orders_created?: number
          orders_valid?: number
          returned?: number
          revenue_vnd?: number
          sort_order?: number
          spend_vnd?: number
          to_date?: string
          untagged_orders?: number
          web_orders?: number
          web_revenue_vnd?: number
          zalo_orders?: number
          zalo_revenue_vnd?: number
        }
        Relationships: []
      }
      ai_eval_cases: {
        Row: {
          active: boolean
          category: string
          created_at: string
          expected: string
          id: string
          must_not: string | null
          question: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          expected: string
          id?: string
          must_not?: string | null
          question: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          expected?: string
          id?: string
          must_not?: string | null
          question?: string
        }
        Relationships: []
      }
      ai_eval_results: {
        Row: {
          answer: string | null
          case_id: string | null
          created_at: string
          id: number
          question: string
          reason: string | null
          run_id: string
          score: number | null
          searches: NonNullable<Json>
          tone_ok: boolean | null
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          case_id?: string | null
          created_at?: string
          id?: never
          question: string
          reason?: string | null
          run_id: string
          score?: number | null
          searches?: NonNullable<Json>
          tone_ok?: boolean | null
        }
        Update: {
          answer?: string | null
          case_id?: string | null
          created_at?: string
          id?: never
          question?: string
          reason?: string | null
          run_id?: string
          score?: number | null
          searches?: NonNullable<Json>
          tone_ok?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_eval_results_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "ai_eval_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_eval_results_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "ai_eval_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_eval_runs: {
        Row: {
          finished_at: string | null
          id: string
          note: string | null
          passed: number
          prompt_md5: string | null
          score_sum: number
          scored: number
          started_at: string
          started_by: string | null
          tone_ok: number
          total: number
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          note?: string | null
          passed?: number
          prompt_md5?: string | null
          score_sum?: number
          scored?: number
          started_at?: string
          started_by?: string | null
          tone_ok?: number
          total?: number
        }
        Update: {
          finished_at?: string | null
          id?: string
          note?: string | null
          passed?: number
          prompt_md5?: string | null
          score_sum?: number
          scored?: number
          started_at?: string
          started_by?: string | null
          tone_ok?: number
          total?: number
        }
        Relationships: []
      }
      ai_knowledge: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          search_norm: string
          search_tsv: unknown
          source: string
          source_ref: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          search_norm?: string
          search_tsv?: unknown
          source?: string
          source_ref?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          search_norm?: string
          search_tsv?: unknown
          source?: string
          source_ref?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_knowledge_gaps: {
        Row: {
          created_at: string
          id: string
          question: string
          resolved_at: string | null
          resolved_by: string | null
          thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          question: string
          resolved_at?: string | null
          resolved_by?: string | null
          thread_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          question?: string
          resolved_at?: string | null
          resolved_by?: string | null
          thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_knowledge_gaps_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_knowledge_gaps_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_knowledge_gaps_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_learning_cursor: {
        Row: {
          id: boolean
          last_message_at: string
          last_run_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          last_message_at?: string
          last_run_at?: string | null
        }
        Update: {
          id?: boolean
          last_message_at?: string
          last_run_at?: string | null
        }
        Relationships: []
      }
      ai_prompts: {
        Row: {
          id: boolean
          system_prompt: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          system_prompt: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      ai_reply_sources: {
        Row: {
          created_at: string
          id: number
          knowledge_ids: string[]
          query: string
          thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          knowledge_ids?: string[]
          query: string
          thread_id?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          knowledge_ids?: string[]
          query?: string
          thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_reply_sources_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_reply_sources_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_reply_sources_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_suggested_replies: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          id: string
          sort_order: number
          text: string
          text_en: string | null
          text_ms: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          sort_order?: number
          text: string
          text_en?: string | null
          text_ms?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          sort_order?: number
          text?: string
          text_en?: string | null
          text_ms?: string | null
        }
        Relationships: []
      }
      ai_voice_commands: {
        Row: {
          created_at: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      app_config: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value_en: string | null
          value_ms: string | null
          value_vi: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value_en?: string | null
          value_ms?: string | null
          value_vi?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value_en?: string | null
          value_ms?: string | null
          value_vi?: string | null
        }
        Relationships: []
      }
      app_events: {
        Row: {
          created_at: string
          id: number
          name: string
          props: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          name: string
          props?: NonNullable<Json>
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: never
          name?: string
          props?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      app_orders: {
        Row: {
          address: string
          created_at: string
          customer_name: string
          discount_percent: number
          gift_voucher_code: string | null
          gift_voucher_discount: number
          gift_voucher_id: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          list_price: number
          market: string
          message_id: string | null
          note: string | null
          phone: string
          phone_digits: string
          product_name: string
          quantity: number
          reference: string
          referral_discount: number
          referral_id: string | null
          staff_note: string | null
          status: string
          store_item_id: string | null
          thread_id: string | null
          total_amount: number
          unit_price: number
          updated_at: string
          user_id: string
          voucher_discount: number
          voucher_id: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string
          customer_name: string
          discount_percent?: number
          gift_voucher_code?: string | null
          gift_voucher_discount?: number
          gift_voucher_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          list_price: number
          market: string
          message_id?: string | null
          note?: string | null
          phone: string
          phone_digits: string
          product_name: string
          quantity: number
          reference: string
          referral_discount?: number
          referral_id?: string | null
          staff_note?: string | null
          status?: string
          store_item_id?: string | null
          thread_id?: string | null
          total_amount: number
          unit_price: number
          updated_at?: string
          user_id: string
          voucher_discount?: number
          voucher_id?: string | null
        }
        Update: {
          address?: string
          created_at?: string
          customer_name?: string
          discount_percent?: number
          gift_voucher_code?: string | null
          gift_voucher_discount?: number
          gift_voucher_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          list_price?: number
          market?: string
          message_id?: string | null
          note?: string | null
          phone?: string
          phone_digits?: string
          product_name?: string
          quantity?: number
          reference?: string
          referral_discount?: number
          referral_id?: string | null
          staff_note?: string | null
          status?: string
          store_item_id?: string | null
          thread_id?: string | null
          total_amount?: number
          unit_price?: number
          updated_at?: string
          user_id?: string
          voucher_discount?: number
          voucher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_orders_gift_voucher_id_fkey"
            columns: ["gift_voucher_id"]
            isOneToOne: false
            referencedRelation: "voucher_grants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_store_item_id_fkey"
            columns: ["store_item_id"]
            isOneToOne: false
            referencedRelation: "store_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_orders_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "referral_vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      app_popup_views: {
        Row: {
          clicks: number
          first_seen_at: string
          last_seen_at: string
          popup_id: string
          user_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          clicks?: number
          first_seen_at?: string
          last_seen_at?: string
          popup_id: string
          user_id: string
          views?: number
        }
        Update: {
          clicks?: number
          first_seen_at?: string
          last_seen_at?: string
          popup_id?: string
          user_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_popup_views_popup_id_fkey"
            columns: ["popup_id"]
            isOneToOne: false
            referencedRelation: "app_popups"
            referencedColumns: ["id"]
          },
        ]
      }
      app_popups: {
        Row: {
          audience: string
          body: string | null
          created_at: string
          cta_label: string | null
          enabled: boolean
          ends_at: string
          frequency: string
          id: string
          image_aspect: number | null
          image_url: string | null
          layout: string
          link_kind: string
          link_target: string | null
          market: string
          name: string
          priority: number
          starts_at: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body?: string | null
          created_at?: string
          cta_label?: string | null
          enabled?: boolean
          ends_at: string
          frequency?: string
          id?: string
          image_aspect?: number | null
          image_url?: string | null
          layout?: string
          link_kind?: string
          link_target?: string | null
          market?: string
          name: string
          priority?: number
          starts_at: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audience?: string
          body?: string | null
          created_at?: string
          cta_label?: string | null
          enabled?: boolean
          ends_at?: string
          frequency?: string
          id?: string
          image_aspect?: number | null
          image_url?: string | null
          layout?: string
          link_kind?: string
          link_target?: string | null
          market?: string
          name?: string
          priority?: number
          starts_at?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      appointment_days_filled: {
        Row: {
          day: string
          filled_at: string
          specialist_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          filled_at?: string
          specialist_id: string
        }
        Update: {
          day?: string
          filled_at?: string
          specialist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_days_filled_specialist_id_fkey"
            columns: ["specialist_id"]
            isOneToOne: false
            referencedRelation: "specialists"
            referencedColumns: ["user_id"]
          },
        ]
      }
      appointment_notify_recipients: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      appointment_slots: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          specialist_id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          specialist_id: string
          starts_at: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          specialist_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_slots_specialist_id_fkey"
            columns: ["specialist_id"]
            isOneToOne: false
            referencedRelation: "specialists"
            referencedColumns: ["user_id"]
          },
        ]
      }
      appointments: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          ends_at: string
          id: string
          is_review: boolean
          note: string | null
          slot_id: string | null
          specialist_id: string
          staff_note: string | null
          staff_reminded_at: string | null
          starts_at: string
          status: string
          thread_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          ends_at: string
          id?: string
          is_review?: boolean
          note?: string | null
          slot_id?: string | null
          specialist_id: string
          staff_note?: string | null
          staff_reminded_at?: string | null
          starts_at: string
          status?: string
          thread_id?: string | null
          topic: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          is_review?: boolean
          note?: string | null
          slot_id?: string | null
          specialist_id?: string
          staff_note?: string | null
          staff_reminded_at?: string | null
          starts_at?: string
          status?: string
          thread_id?: string | null
          topic?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "appointment_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_specialist_id_fkey"
            columns: ["specialist_id"]
            isOneToOne: false
            referencedRelation: "specialists"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "appointments_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      articles: {
        Row: {
          body: string | null
          cover_image_url: string | null
          id: string
          published_at: string
          read_time_minutes: number | null
          tag: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          cover_image_url?: string | null
          id?: string
          published_at?: string
          read_time_minutes?: number | null
          tag: string
          title: string
        }
        Update: {
          body?: string | null
          cover_image_url?: string | null
          id?: string
          published_at?: string
          read_time_minutes?: number | null
          tag?: string
          title?: string
        }
        Relationships: []
      }
      blocked_community_users: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      calls: {
        Row: {
          answered_at: string | null
          answered_by: string | null
          appointment_id: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
          declined_by: string[]
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          holds_line: boolean
          id: string
          media: string
          room_name: string
          status: string
          thread_id: string | null
          log_call_to_thread: undefined | null
        }
        ComputedFields: "log_call_to_thread"
        Insert: {
          answered_at?: string | null
          answered_by?: string | null
          appointment_id?: string | null
          callee_id?: string | null
          caller_id: string
          created_at?: string
          declined_by?: string[]
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          holds_line?: boolean
          id?: string
          media?: string
          room_name: string
          status?: string
          thread_id?: string | null
        }
        Update: {
          answered_at?: string | null
          answered_by?: string | null
          appointment_id?: string | null
          callee_id?: string | null
          caller_id?: string
          created_at?: string
          declined_by?: string[]
          duration_seconds?: number | null
          end_reason?: string | null
          ended_at?: string | null
          holds_line?: boolean
          id?: string
          media?: string
          room_name?: string
          status?: string
          thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calls_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calls_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_participants: {
        Row: {
          challenge_id: string
          completed_at: string | null
          id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          completed_at?: string | null
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          description: string | null
          description_en: string | null
          description_ms: string | null
          end_date: string | null
          icon: string
          id: string
          start_date: string
          target_streak_days: number
          title: string
          title_en: string | null
          title_ms: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          description_en?: string | null
          description_ms?: string | null
          end_date?: string | null
          icon?: string
          id?: string
          start_date?: string
          target_streak_days?: number
          title: string
          title_en?: string | null
          title_ms?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          description?: string | null
          description_en?: string | null
          description_ms?: string | null
          end_date?: string | null
          icon?: string
          id?: string
          start_date?: string
          target_streak_days?: number
          title?: string
          title_en?: string | null
          title_ms?: string | null
        }
        Relationships: []
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment_path: string | null
          body: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          read_at: string | null
          reply_to_message_id: string | null
          sender_id: string | null
          sender_type: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_path?: string | null
          body: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          read_at?: string | null
          reply_to_message_id?: string | null
          sender_id?: string | null
          sender_type: string
          thread_id: string
        }
        Update: {
          attachment_path?: string | null
          body?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          read_at?: string | null
          reply_to_message_id?: string | null
          sender_id?: string | null
          sender_type?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_reply_to_message_id_fkey"
            columns: ["reply_to_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          assigned_specialist_id: string | null
          created_at: string
          id: string
          kind: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_specialist_id?: string | null
          created_at?: string
          id?: string
          kind: string
          status?: string
          user_id: string
        }
        Update: {
          assigned_specialist_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      coin_entries: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          note: string | null
          program_day_id: string | null
          streak_milestone: number | null
          user_id: string
          user_program_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          program_day_id?: string | null
          streak_milestone?: number | null
          user_id: string
          user_program_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          program_day_id?: string | null
          streak_milestone?: number | null
          user_id?: string
          user_program_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coin_entries_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_entries_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_gift_claims: {
        Row: {
          balance_at_claim: number
          claimed_at: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_at_claim: number
          claimed_at?: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          note?: string | null
          user_id: string
        }
        Update: {
          balance_at_claim?: number
          claimed_at?: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      coin_settings: {
        Row: {
          active: boolean
          coins_per_day: number
          coins_per_streak: number
          gift_threshold: number
          id: boolean
          plan_codes: string[]
          streak_milestones: number[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          coins_per_day?: number
          coins_per_streak?: number
          gift_threshold?: number
          id?: boolean
          plan_codes?: string[]
          streak_milestones?: number[]
          updated_at?: string
        }
        Update: {
          active?: boolean
          coins_per_day?: number
          coins_per_streak?: number
          gift_threshold?: number
          id?: boolean
          plan_codes?: string[]
          streak_milestones?: number[]
          updated_at?: string
        }
        Relationships: []
      }
      comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          reaction?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          author_avatar_url: string | null
          author_id: string | null
          author_name: string | null
          comments_count: number
          created_at: string
          day_milestone: number | null
          hidden: boolean
          id: string
          image_url: string | null
          is_official: boolean
          likes_count: number
          media_feed_urls: string[]
          media_heights: number[]
          media_poster_urls: string[]
          media_thumbnail_urls: string[]
          media_urls: string[]
          media_widths: number[]
          notify_enabled: boolean
          phase_milestone: string | null
          pinned: boolean
          pinned_content: string | null
          pinned_content_malay: string | null
          pinned_content_us: string | null
          pinned_markets: string[] | null
          pinned_thumbnail_url: string | null
          pinned_thumbnail_url_malay: string | null
          pinned_thumbnail_url_us: string | null
          pinned_title: string | null
          pinned_title_malay: string | null
          pinned_title_us: string | null
          post_type: string
          progress_snapshot: Json | null
          saves_count: number
          seed_likes: number
          status: string
          tag: string | null
          target_markets: string[] | null
          text: string
          text_malay: string | null
          text_us: string | null
          title: string | null
          title_malay: string | null
          title_us: string | null
        }
        ComputedFields: never
        Insert: {
          author_avatar_url?: string | null
          author_id?: string | null
          author_name?: string | null
          comments_count?: number
          created_at?: string
          day_milestone?: number | null
          hidden?: boolean
          id?: string
          image_url?: string | null
          is_official?: boolean
          likes_count?: number
          media_feed_urls?: string[]
          media_heights?: number[]
          media_poster_urls?: string[]
          media_thumbnail_urls?: string[]
          media_urls?: string[]
          media_widths?: number[]
          notify_enabled?: boolean
          phase_milestone?: string | null
          pinned?: boolean
          pinned_content?: string | null
          pinned_content_malay?: string | null
          pinned_content_us?: string | null
          pinned_markets?: string[] | null
          pinned_thumbnail_url?: string | null
          pinned_thumbnail_url_malay?: string | null
          pinned_thumbnail_url_us?: string | null
          pinned_title?: string | null
          pinned_title_malay?: string | null
          pinned_title_us?: string | null
          post_type?: string
          progress_snapshot?: Json | null
          saves_count?: number
          seed_likes?: number
          status?: string
          tag?: string | null
          target_markets?: string[] | null
          text: string
          text_malay?: string | null
          text_us?: string | null
          title?: string | null
          title_malay?: string | null
          title_us?: string | null
        }
        Update: {
          author_avatar_url?: string | null
          author_id?: string | null
          author_name?: string | null
          comments_count?: number
          created_at?: string
          day_milestone?: number | null
          hidden?: boolean
          id?: string
          image_url?: string | null
          is_official?: boolean
          likes_count?: number
          media_feed_urls?: string[]
          media_heights?: number[]
          media_poster_urls?: string[]
          media_thumbnail_urls?: string[]
          media_urls?: string[]
          media_widths?: number[]
          notify_enabled?: boolean
          phase_milestone?: string | null
          pinned?: boolean
          pinned_content?: string | null
          pinned_content_malay?: string | null
          pinned_content_us?: string | null
          pinned_markets?: string[] | null
          pinned_thumbnail_url?: string | null
          pinned_thumbnail_url_malay?: string | null
          pinned_thumbnail_url_us?: string | null
          pinned_title?: string | null
          pinned_title_malay?: string | null
          pinned_title_us?: string | null
          post_type?: string
          progress_snapshot?: Json | null
          saves_count?: number
          seed_likes?: number
          status?: string
          tag?: string | null
          target_markets?: string[] | null
          text?: string
          text_malay?: string | null
          text_us?: string | null
          title?: string | null
          title_malay?: string | null
          title_us?: string | null
        }
        Relationships: []
      }
      content_reports: {
        Row: {
          content_id: string
          content_type: string
          created_at: string
          id: string
          note: string | null
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          created_at?: string
          id?: string
          note?: string | null
          reason: string
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string
          id?: string
          note?: string | null
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: []
      }
      daily_check_ins: {
        Row: {
          check_in_date: string
          created_at: string
          day_number: number | null
          id: string
          mood: string
          post_id: string | null
          shared: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_in_date: string
          created_at?: string
          day_number?: number | null
          id?: string
          mood: string
          post_id?: string | null
          shared?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          check_in_date?: string
          created_at?: string
          day_number?: number | null
          id?: string
          mood?: string
          post_id?: string | null
          shared?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_check_ins_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_check_ins_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      day_video_watch: {
        Row: {
          buckets: number[]
          duration_sec: number
          first_watched_at: string
          last_position_sec: number
          last_watched_at: string
          max_position_sec: number
          playback_id: string
          program_day_id: string
          sessions: number
          user_id: string
          user_program_id: string
          watched_pct: number
          watched_sec: number
        }
        ComputedFields: never
        Insert: {
          buckets?: number[]
          duration_sec?: number
          first_watched_at?: string
          last_position_sec?: number
          last_watched_at?: string
          max_position_sec?: number
          playback_id: string
          program_day_id: string
          sessions?: number
          user_id: string
          user_program_id: string
          watched_pct?: number
          watched_sec?: number
        }
        Update: {
          buckets?: number[]
          duration_sec?: number
          first_watched_at?: string
          last_position_sec?: number
          last_watched_at?: string
          max_position_sec?: number
          playback_id?: string
          program_day_id?: string
          sessions?: number
          user_id?: string
          user_program_id?: string
          watched_pct?: number
          watched_sec?: number
        }
        Relationships: [
          {
            foreignKeyName: "day_video_watch_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_video_watch_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_references: {
        Row: {
          clip_path: string | null
          config: NonNullable<Json>
          created_at: string
          id: string
          program_day_id: string
          published: boolean
          track: Json | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          clip_path?: string | null
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          program_day_id: string
          published?: boolean
          track?: Json | null
          updated_at?: string
          version?: number
        }
        Update: {
          clip_path?: string | null
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          program_day_id?: string
          published?: boolean
          track?: Json | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "exercise_references_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: true
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
        ]
      }
      faq_items: {
        Row: {
          active: boolean
          answer_en: string | null
          answer_ms: string | null
          answer_vi: string
          created_at: string
          id: string
          question_en: string | null
          question_ms: string | null
          question_vi: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          answer_en?: string | null
          answer_ms?: string | null
          answer_vi: string
          created_at?: string
          id?: string
          question_en?: string | null
          question_ms?: string | null
          question_vi: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          answer_en?: string | null
          answer_ms?: string | null
          answer_vi?: string
          created_at?: string
          id?: string
          question_en?: string | null
          question_ms?: string | null
          question_vi?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      form_reviews: {
        Row: {
          clip_deleted_at: string | null
          created_at: string
          day_label: string | null
          day_number: number | null
          id: string
          message_id: string
          program_day_id: string | null
          reply_message_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          thread_id: string
          user_id: string
          user_program_id: string | null
          video_bytes: number | null
        }
        ComputedFields: never
        Insert: {
          clip_deleted_at?: string | null
          created_at?: string
          day_label?: string | null
          day_number?: number | null
          id?: string
          message_id: string
          program_day_id?: string | null
          reply_message_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          thread_id: string
          user_id: string
          user_program_id?: string | null
          video_bytes?: number | null
        }
        Update: {
          clip_deleted_at?: string | null
          created_at?: string
          day_label?: string | null
          day_number?: number | null
          id?: string
          message_id?: string
          program_day_id?: string | null
          reply_message_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          thread_id?: string
          user_id?: string
          user_program_id?: string | null
          video_bytes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "form_reviews_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_reply_message_id_fkey"
            columns: ["reply_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_reviews_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_community_comments: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_community_comments_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_community_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_community_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hidden_community_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_documents: {
        Row: {
          body: string
          doc_key: string
          language: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          doc_key: string
          language: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          doc_key?: string
          language?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_avatar_url: string | null
          actor_id: string | null
          actor_is_official: boolean
          actor_name: string | null
          body: string | null
          created_at: string
          destination: string | null
          group_actor_ids: string[]
          id: string
          push_body: string | null
          push_title: string | null
          reaction_type: string | null
          read: boolean
          related_chat_thread_id: string | null
          related_comment_id: string | null
          related_day_id: string | null
          related_parent_comment_id: string | null
          related_post_id: string | null
          related_product_id: string | null
          second_actor_name: string | null
          system_key: string | null
          title: string
          type: string
          upsell_campaign_id: string | null
          user_id: string
          voucher_campaign_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_avatar_url?: string | null
          actor_id?: string | null
          actor_is_official?: boolean
          actor_name?: string | null
          body?: string | null
          created_at?: string
          destination?: string | null
          group_actor_ids?: string[]
          id?: string
          push_body?: string | null
          push_title?: string | null
          reaction_type?: string | null
          read?: boolean
          related_chat_thread_id?: string | null
          related_comment_id?: string | null
          related_day_id?: string | null
          related_parent_comment_id?: string | null
          related_post_id?: string | null
          related_product_id?: string | null
          second_actor_name?: string | null
          system_key?: string | null
          title: string
          type: string
          upsell_campaign_id?: string | null
          user_id: string
          voucher_campaign_id?: string | null
        }
        Update: {
          actor_avatar_url?: string | null
          actor_id?: string | null
          actor_is_official?: boolean
          actor_name?: string | null
          body?: string | null
          created_at?: string
          destination?: string | null
          group_actor_ids?: string[]
          id?: string
          push_body?: string | null
          push_title?: string | null
          reaction_type?: string | null
          read?: boolean
          related_chat_thread_id?: string | null
          related_comment_id?: string | null
          related_day_id?: string | null
          related_parent_comment_id?: string | null
          related_post_id?: string | null
          related_product_id?: string | null
          second_actor_name?: string | null
          system_key?: string | null
          title?: string
          type?: string
          upsell_campaign_id?: string | null
          user_id?: string
          voucher_campaign_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_chat_thread_id_fkey"
            columns: ["related_chat_thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_chat_thread_id_fkey"
            columns: ["related_chat_thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_chat_thread_id_fkey"
            columns: ["related_chat_thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_comment_id_fkey"
            columns: ["related_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_day_id_fkey"
            columns: ["related_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_parent_comment_id_fkey"
            columns: ["related_parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_post_id_fkey"
            columns: ["related_post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_post_id_fkey"
            columns: ["related_post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_related_product_id_fkey"
            columns: ["related_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_upsell_campaign_id_fkey"
            columns: ["upsell_campaign_id"]
            isOneToOne: false
            referencedRelation: "upsell_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_voucher_campaign_id_fkey"
            columns: ["voucher_campaign_id"]
            isOneToOne: false
            referencedRelation: "voucher_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_question_texts: {
        Row: {
          language: string
          options: string[]
          question_key: string
          subtitle: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          language: string
          options: string[]
          question_key: string
          subtitle?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          language?: string
          options?: string[]
          question_key?: string
          subtitle?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      orders: {
        Row: {
          activated_at: string | null
          activated_by_user_id: string | null
          activation_code: string
          created_at: string
          email: string | null
          id: string
          order_date: string
          phone: string | null
          product_id: string
          shopify_order_id: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by_user_id?: string | null
          activation_code: string
          created_at?: string
          email?: string | null
          id?: string
          order_date?: string
          phone?: string | null
          product_id: string
          shopify_order_id?: number | null
          status?: string
        }
        Update: {
          activated_at?: string | null
          activated_by_user_id?: string | null
          activation_code?: string
          created_at?: string
          email?: string | null
          id?: string
          order_date?: string
          phone?: string | null
          product_id?: string
          shopify_order_id?: number | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      pain_logs: {
        Row: {
          id: string
          logged_at: string
          note: string | null
          program_day_id: string | null
          score: number
          user_id: string
          user_program_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          logged_at?: string
          note?: string | null
          program_day_id?: string | null
          score: number
          user_id: string
          user_program_id: string
        }
        Update: {
          id?: string
          logged_at?: string
          note?: string | null
          program_day_id?: string | null
          score?: number
          user_id?: string
          user_program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pain_logs_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pain_logs_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      phase_promos: {
        Row: {
          apple_product_id: string | null
          cross_sell_badge: string | null
          cross_sell_cta_url: string | null
          cross_sell_description: string | null
          cross_sell_image_url: string | null
          cross_sell_title: string | null
          cross_sell_video_url: string | null
          google_product_id: string | null
          id: string
          phase_id: string
          sales_enabled: boolean
          translations: NonNullable<Json>
          unlock_badge: string | null
          unlock_benefits: Json | null
          unlock_description: string | null
          unlock_image_url: string | null
          unlock_package_desc: string | null
          unlock_package_name: string | null
          unlock_price_label: string | null
          unlock_subtitle: string | null
          unlock_title: string | null
          unlock_video_url: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          apple_product_id?: string | null
          cross_sell_badge?: string | null
          cross_sell_cta_url?: string | null
          cross_sell_description?: string | null
          cross_sell_image_url?: string | null
          cross_sell_title?: string | null
          cross_sell_video_url?: string | null
          google_product_id?: string | null
          id?: string
          phase_id: string
          sales_enabled?: boolean
          translations?: NonNullable<Json>
          unlock_badge?: string | null
          unlock_benefits?: Json | null
          unlock_description?: string | null
          unlock_image_url?: string | null
          unlock_package_desc?: string | null
          unlock_package_name?: string | null
          unlock_price_label?: string | null
          unlock_subtitle?: string | null
          unlock_title?: string | null
          unlock_video_url?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          apple_product_id?: string | null
          cross_sell_badge?: string | null
          cross_sell_cta_url?: string | null
          cross_sell_description?: string | null
          cross_sell_image_url?: string | null
          cross_sell_title?: string | null
          cross_sell_video_url?: string | null
          google_product_id?: string | null
          id?: string
          phase_id?: string
          sales_enabled?: boolean
          translations?: NonNullable<Json>
          unlock_badge?: string | null
          unlock_benefits?: Json | null
          unlock_description?: string | null
          unlock_image_url?: string | null
          unlock_package_desc?: string | null
          unlock_package_name?: string | null
          unlock_price_label?: string | null
          unlock_subtitle?: string | null
          unlock_title?: string | null
          unlock_video_url?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phase_promos_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: true
            referencedRelation: "program_phases"
            referencedColumns: ["id"]
          },
        ]
      }
      phase_purchases: {
        Row: {
          apple_original_transaction_id: string | null
          apple_transaction_id: string | null
          google_order_id: string | null
          google_purchase_token: string | null
          id: string
          phase_id: string
          platform: string
          purchased_at: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          apple_original_transaction_id?: string | null
          apple_transaction_id?: string | null
          google_order_id?: string | null
          google_purchase_token?: string | null
          id?: string
          phase_id: string
          platform?: string
          purchased_at?: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          apple_original_transaction_id?: string | null
          apple_transaction_id?: string | null
          google_order_id?: string | null
          google_purchase_token?: string | null
          id?: string
          phase_id?: string
          platform?: string
          purchased_at?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phase_purchases_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: false
            referencedRelation: "program_phases"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_avatar_url: string | null
          author_id: string
          author_name: string | null
          created_at: string
          hidden: boolean
          id: string
          image_url: string | null
          likes_count: number
          parent_comment_id: string | null
          post_id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          author_avatar_url?: string | null
          author_id: string
          author_name?: string | null
          created_at?: string
          hidden?: boolean
          id?: string
          image_url?: string | null
          likes_count?: number
          parent_comment_id?: string | null
          post_id: string
          text: string
        }
        Update: {
          author_avatar_url?: string | null
          author_id?: string
          author_name?: string | null
          created_at?: string
          hidden?: boolean
          id?: string
          image_url?: string | null
          likes_count?: number
          parent_comment_id?: string | null
          post_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reaction?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_saves: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_feed_ranked"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      product_activation_contacts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          claimed_at: string | null
          claimed_by_user_id: string | null
          contact_type: string
          contact_value: string
          created_at: string
          disabled: boolean
          id: string
          normalized_value: string
          note: string | null
          product_id: string
          source_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          contact_type: string
          contact_value: string
          created_at?: string
          disabled?: boolean
          id?: string
          normalized_value: string
          note?: string | null
          product_id: string
          source_order_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          claimed_at?: string | null
          claimed_by_user_id?: string | null
          contact_type?: string
          contact_value?: string
          created_at?: string
          disabled?: boolean
          id?: string
          normalized_value?: string
          note?: string | null
          product_id?: string
          source_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_activation_contacts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_activation_contacts_source_order_id_fkey"
            columns: ["source_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          accent_color_key: string
          category: string
          created_at: string
          id: string
          name: string
          name_en: string | null
          name_ms: string | null
          roadmap_published: boolean
          total_days: number
        }
        ComputedFields: never
        Insert: {
          accent_color_key?: string
          category: string
          created_at?: string
          id: string
          name: string
          name_en?: string | null
          name_ms?: string | null
          roadmap_published?: boolean
          total_days?: number
        }
        Update: {
          accent_color_key?: string
          category?: string
          created_at?: string
          id?: string
          name?: string
          name_en?: string | null
          name_ms?: string | null
          roadmap_published?: boolean
          total_days?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          access_level: string
          account_type: string
          app_role: string
          avatar_url: string | null
          country: string | null
          country_confirmed: boolean
          created_at: string
          created_by: string | null
          daily_reminder_enabled: boolean
          daily_reminder_time: string
          dark_mode: boolean
          data_sharing_enabled: boolean
          deleted_at: string | null
          email: string | null
          evening_reminder_enabled: boolean
          evening_reminder_time: string
          expires_at: string | null
          full_name: string | null
          goal: string | null
          id: string
          intake_answers: NonNullable<Json>
          language: string
          language_explicit: boolean
          last_login_at: string | null
          locked: boolean
          notes: string | null
          notify_comments: boolean
          notify_community: boolean
          notify_reactions: boolean
          notify_replies: boolean
          onboarding_completed: boolean
          phone: string | null
          treatment_area: string | null
          updated_at: string
          username: string | null
          water_goal_cups: number
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          account_type?: string
          app_role?: string
          avatar_url?: string | null
          country?: string | null
          country_confirmed?: boolean
          created_at?: string
          created_by?: string | null
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          dark_mode?: boolean
          data_sharing_enabled?: boolean
          deleted_at?: string | null
          email?: string | null
          evening_reminder_enabled?: boolean
          evening_reminder_time?: string
          expires_at?: string | null
          full_name?: string | null
          goal?: string | null
          id: string
          intake_answers?: NonNullable<Json>
          language?: string
          language_explicit?: boolean
          last_login_at?: string | null
          locked?: boolean
          notes?: string | null
          notify_comments?: boolean
          notify_community?: boolean
          notify_reactions?: boolean
          notify_replies?: boolean
          onboarding_completed?: boolean
          phone?: string | null
          treatment_area?: string | null
          updated_at?: string
          username?: string | null
          water_goal_cups?: number
        }
        Update: {
          access_level?: string
          account_type?: string
          app_role?: string
          avatar_url?: string | null
          country?: string | null
          country_confirmed?: boolean
          created_at?: string
          created_by?: string | null
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          dark_mode?: boolean
          data_sharing_enabled?: boolean
          deleted_at?: string | null
          email?: string | null
          evening_reminder_enabled?: boolean
          evening_reminder_time?: string
          expires_at?: string | null
          full_name?: string | null
          goal?: string | null
          id?: string
          intake_answers?: NonNullable<Json>
          language?: string
          language_explicit?: boolean
          last_login_at?: string | null
          locked?: boolean
          notes?: string | null
          notify_comments?: boolean
          notify_community?: boolean
          notify_reactions?: boolean
          notify_replies?: boolean
          onboarding_completed?: boolean
          phone?: string | null
          treatment_area?: string | null
          updated_at?: string
          username?: string | null
          water_goal_cups?: number
        }
        Relationships: []
      }
      program_days: {
        Row: {
          day_number: number
          day_type: string
          id: string
          mux_playback_id_malay: string | null
          mux_playback_id_us: string | null
          mux_playback_id_vn: string | null
          phase_id: string
          product_id: string
          support_tools_label_malay: string | null
          support_tools_label_us: string | null
          support_tools_label_vn: string | null
          support_tools_url_malay: string | null
          support_tools_url_us: string | null
          support_tools_url_vn: string | null
          video_url_malay: string | null
          video_url_us: string | null
          video_url_vn: string | null
        }
        ComputedFields: never
        Insert: {
          day_number: number
          day_type: string
          id?: string
          mux_playback_id_malay?: string | null
          mux_playback_id_us?: string | null
          mux_playback_id_vn?: string | null
          phase_id: string
          product_id: string
          support_tools_label_malay?: string | null
          support_tools_label_us?: string | null
          support_tools_label_vn?: string | null
          support_tools_url_malay?: string | null
          support_tools_url_us?: string | null
          support_tools_url_vn?: string | null
          video_url_malay?: string | null
          video_url_us?: string | null
          video_url_vn?: string | null
        }
        Update: {
          day_number?: number
          day_type?: string
          id?: string
          mux_playback_id_malay?: string | null
          mux_playback_id_us?: string | null
          mux_playback_id_vn?: string | null
          phase_id?: string
          product_id?: string
          support_tools_label_malay?: string | null
          support_tools_label_us?: string | null
          support_tools_label_vn?: string | null
          support_tools_url_malay?: string | null
          support_tools_url_us?: string | null
          support_tools_url_vn?: string | null
          video_url_malay?: string | null
          video_url_us?: string | null
          video_url_vn?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "program_days_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: false
            referencedRelation: "program_phases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_days_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      program_phases: {
        Row: {
          day_end: number
          day_start: number
          id: string
          name: string
          name_en: string | null
          name_ms: string | null
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          day_end: number
          day_start: number
          id?: string
          name: string
          name_en?: string | null
          name_ms?: string | null
          product_id: string
          sort_order: number
        }
        Update: {
          day_end?: number
          day_start?: number
          id?: string
          name?: string
          name_en?: string | null
          name_ms?: string | null
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "program_phases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          device_info: string | null
          expo_push_token: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: string | null
          expo_push_token: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: string | null
          expo_push_token?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      quiz_questions: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          phase_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          id?: string
          phase_id: string
          sort_order?: number
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          phase_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: false
            referencedRelation: "program_phases"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_clicks: {
        Row: {
          code: string
          created_at: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: never
          ip_hash: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_vouchers: {
        Row: {
          amount: number
          amount_accessory: number | null
          amount_device: number | null
          available_from: string
          created_at: string
          expires_at: string
          gift_order_id: string | null
          id: string
          kind: string
          market: string
          referral_id: string
          status: string
          used_at: string | null
          used_order_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_accessory?: number | null
          amount_device?: number | null
          available_from: string
          created_at?: string
          expires_at: string
          gift_order_id?: string | null
          id?: string
          kind?: string
          market: string
          referral_id: string
          status?: string
          used_at?: string | null
          used_order_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          amount_accessory?: number | null
          amount_device?: number | null
          available_from?: string
          created_at?: string
          expires_at?: string
          gift_order_id?: string | null
          id?: string
          kind?: string
          market?: string
          referral_id?: string
          status?: string
          used_at?: string | null
          used_order_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_vouchers_gift_order_id_fkey"
            columns: ["gift_order_id"]
            isOneToOne: false
            referencedRelation: "app_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_vouchers_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_vouchers_used_order_id_fkey"
            columns: ["used_order_id"]
            isOneToOne: false
            referencedRelation: "app_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          device_id: string | null
          friend_discount: number
          id: string
          note: string | null
          order_id: string | null
          referred_id: string
          referrer_id: string
          source: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          device_id?: string | null
          friend_discount?: number
          id?: string
          note?: string | null
          order_id?: string | null
          referred_id: string
          referrer_id: string
          source?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          device_id?: string | null
          friend_discount?: number
          id?: string
          note?: string | null
          order_id?: string | null
          referred_id?: string
          referrer_id?: string
          source?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "app_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      site_content: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      specialist_weekly_hours: {
        Row: {
          ends_at: string
          id: string
          iso_dow: number
          specialist_id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          ends_at: string
          id?: string
          iso_dow: number
          specialist_id: string
          starts_at: string
        }
        Update: {
          ends_at?: string
          id?: string
          iso_dow?: number
          specialist_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "specialist_weekly_hours_specialist_id_fkey"
            columns: ["specialist_id"]
            isOneToOne: false
            referencedRelation: "specialists"
            referencedColumns: ["user_id"]
          },
        ]
      }
      specialists: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          gap_minutes: number
          meet_url: string | null
          slot_minutes: number
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          gap_minutes?: number
          meet_url?: string | null
          slot_minutes?: number
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          gap_minutes?: number
          meet_url?: string | null
          slot_minutes?: number
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_alerts: {
        Row: {
          body: string | null
          created_at: string
          customer_id: string | null
          dedupe_key: string
          event_count: number
          form_review_id: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          last_event_at: string
          subscription_id: string | null
          thread_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          customer_id?: string | null
          dedupe_key: string
          event_count?: number
          form_review_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          last_event_at?: string
          subscription_id?: string | null
          thread_id?: string | null
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          customer_id?: string | null
          dedupe_key?: string
          event_count?: number
          form_review_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          last_event_at?: string
          subscription_id?: string | null
          thread_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_alerts_form_review_id_fkey"
            columns: ["form_review_id"]
            isOneToOne: false
            referencedRelation: "form_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_alerts_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "user_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_alerts_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "ai_chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_alerts_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_thread_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_alerts_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      store_campaigns: {
        Row: {
          created_at: string
          enabled: boolean
          ends_at: string
          id: string
          items: NonNullable<Json>
          market: string
          popup_body: string | null
          popup_cta: string
          popup_eyebrow: string | null
          popup_image_url: string | null
          popup_note: string | null
          popup_title: string
          price_label: string
          roadmap_from_day: number
          show_roadmap: boolean
          show_store_popup: boolean
          show_store_tag: boolean
          starts_at: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          ends_at: string
          id: string
          items?: NonNullable<Json>
          market: string
          popup_body?: string | null
          popup_cta: string
          popup_eyebrow?: string | null
          popup_image_url?: string | null
          popup_note?: string | null
          popup_title: string
          price_label: string
          roadmap_from_day?: number
          show_roadmap?: boolean
          show_store_popup?: boolean
          show_store_tag?: boolean
          starts_at: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          ends_at?: string
          id?: string
          items?: NonNullable<Json>
          market?: string
          popup_body?: string | null
          popup_cta?: string
          popup_eyebrow?: string | null
          popup_image_url?: string | null
          popup_note?: string | null
          popup_title?: string
          price_label?: string
          roadmap_from_day?: number
          show_roadmap?: boolean
          show_store_popup?: boolean
          show_store_tag?: boolean
          starts_at?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      store_categories: {
        Row: {
          group_key: string
          has_trial: boolean
          id: string
          is_primary: boolean
          market: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          group_key?: string
          has_trial?: boolean
          id: string
          is_primary?: boolean
          market?: string
          sort_order?: number
          title: string
        }
        Update: {
          group_key?: string
          has_trial?: boolean
          id?: string
          is_primary?: boolean
          market?: string
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      store_items: {
        Row: {
          accent_color_key: string
          category_id: string
          description: string | null
          discount_percent: number
          external_link: string | null
          group_key: string
          id: string
          image_url: string | null
          market: string
          name: string
          non_member_price: number | null
          preview_url: string | null
          price_text: string
          product_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          accent_color_key?: string
          category_id: string
          description?: string | null
          discount_percent?: number
          external_link?: string | null
          group_key?: string
          id: string
          image_url?: string | null
          market?: string
          name: string
          non_member_price?: number | null
          preview_url?: string | null
          price_text: string
          product_id?: string | null
          sort_order?: number
        }
        Update: {
          accent_color_key?: string
          category_id?: string
          description?: string | null
          discount_percent?: number
          external_link?: string | null
          group_key?: string
          id?: string
          image_url?: string | null
          market?: string
          name?: string
          non_member_price?: number | null
          preview_url?: string | null
          price_text?: string
          product_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          active: boolean
          ai_chat_per_day: number | null
          apple_product_id: string | null
          badge_en: string | null
          badge_ms: string | null
          badge_vi: string | null
          billing_type: string
          call_minutes_per_month: number | null
          code: string
          created_at: string
          features: NonNullable<Json>
          form_review_mb_per_month: number | null
          google_product_id: string | null
          highlighted: boolean
          id: string
          name_en: string | null
          name_ms: string | null
          name_vi: string
          period_label_en: string | null
          period_label_ms: string | null
          period_label_vi: string | null
          period_months: number | null
          perk_discount_code: string | null
          perk_discount_percent: number | null
          price_amount_vnd: number | null
          price_label_en: string | null
          price_label_ms: string | null
          price_label_vi: string | null
          sort_order: number
          tagline_en: string | null
          tagline_ms: string | null
          tagline_vi: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          ai_chat_per_day?: number | null
          apple_product_id?: string | null
          badge_en?: string | null
          badge_ms?: string | null
          badge_vi?: string | null
          billing_type?: string
          call_minutes_per_month?: number | null
          code: string
          created_at?: string
          features?: NonNullable<Json>
          form_review_mb_per_month?: number | null
          google_product_id?: string | null
          highlighted?: boolean
          id?: string
          name_en?: string | null
          name_ms?: string | null
          name_vi: string
          period_label_en?: string | null
          period_label_ms?: string | null
          period_label_vi?: string | null
          period_months?: number | null
          perk_discount_code?: string | null
          perk_discount_percent?: number | null
          price_amount_vnd?: number | null
          price_label_en?: string | null
          price_label_ms?: string | null
          price_label_vi?: string | null
          sort_order?: number
          tagline_en?: string | null
          tagline_ms?: string | null
          tagline_vi?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          ai_chat_per_day?: number | null
          apple_product_id?: string | null
          badge_en?: string | null
          badge_ms?: string | null
          badge_vi?: string | null
          billing_type?: string
          call_minutes_per_month?: number | null
          code?: string
          created_at?: string
          features?: NonNullable<Json>
          form_review_mb_per_month?: number | null
          google_product_id?: string | null
          highlighted?: boolean
          id?: string
          name_en?: string | null
          name_ms?: string | null
          name_vi?: string
          period_label_en?: string | null
          period_label_ms?: string | null
          period_label_vi?: string | null
          period_months?: number | null
          perk_discount_code?: string | null
          perk_discount_percent?: number | null
          price_amount_vnd?: number | null
          price_label_en?: string | null
          price_label_ms?: string | null
          price_label_vi?: string | null
          sort_order?: number
          tagline_en?: string | null
          tagline_ms?: string | null
          tagline_vi?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_notification_templates: {
        Row: {
          body: string
          language: string
          template_key: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          language?: string
          template_key: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          language?: string
          template_key?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      trial_progress: {
        Row: {
          baseline_answers: Json | null
          baseline_insight: string | null
          baseline_insight_for: Json | null
          baseline_score: number | null
          completed_at: string | null
          day_log: NonNullable<Json>
          final_answers: Json | null
          final_insight: string | null
          final_insight_for: Json | null
          final_score: number | null
          product_id: string
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          baseline_answers?: Json | null
          baseline_insight?: string | null
          baseline_insight_for?: Json | null
          baseline_score?: number | null
          completed_at?: string | null
          day_log?: NonNullable<Json>
          final_answers?: Json | null
          final_insight?: string | null
          final_insight_for?: Json | null
          final_score?: number | null
          product_id?: string
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          baseline_answers?: Json | null
          baseline_insight?: string | null
          baseline_insight_for?: Json | null
          baseline_score?: number | null
          completed_at?: string | null
          day_log?: NonNullable<Json>
          final_answers?: Json | null
          final_insight?: string | null
          final_insight_for?: Json | null
          final_score?: number | null
          product_id?: string
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      upsell_campaigns: {
        Row: {
          body: string
          body_en: string | null
          body_ms: string | null
          created_at: string
          created_by: string
          destination: string
          id: string
          processing_started_at: string | null
          recipient_count: number
          scheduled_for: string
          sent_at: string | null
          status: string
          target: string
          title: string
          title_en: string | null
          title_ms: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          body_en?: string | null
          body_ms?: string | null
          created_at?: string
          created_by: string
          destination?: string
          id?: string
          processing_started_at?: string | null
          recipient_count?: number
          scheduled_for: string
          sent_at?: string | null
          status?: string
          target?: string
          title: string
          title_en?: string | null
          title_ms?: string | null
        }
        Update: {
          body?: string
          body_en?: string | null
          body_ms?: string | null
          created_at?: string
          created_by?: string
          destination?: string
          id?: string
          processing_started_at?: string | null
          recipient_count?: number
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          target?: string
          title?: string
          title_en?: string | null
          title_ms?: string | null
        }
        Relationships: []
      }
      user_access_contacts: {
        Row: {
          contact_type: string
          contact_value: string
          created_at: string
          id: string
          normalized_value: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_type: string
          contact_value: string
          created_at?: string
          id?: string
          normalized_value: string
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_type?: string
          contact_value?: string
          created_at?: string
          id?: string
          normalized_value?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_devices: {
        Row: {
          created_at: string
          device_id: string
          first_user_id: string | null
          platform: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          first_user_id?: string | null
          platform?: string | null
        }
        Update: {
          created_at?: string
          device_id?: string
          first_user_id?: string | null
          platform?: string | null
        }
        Relationships: []
      }
      user_program_days: {
        Row: {
          completed_at: string | null
          id: string
          program_day_id: string
          status: string
          user_program_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          id?: string
          program_day_id: string
          status?: string
          user_program_id: string
        }
        Update: {
          completed_at?: string | null
          id?: string
          program_day_id?: string
          status?: string
          user_program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_program_days_program_day_id_fkey"
            columns: ["program_day_id"]
            isOneToOne: false
            referencedRelation: "program_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_program_days_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_programs: {
        Row: {
          activated_at: string
          adherence_pct: number
          current_day: number
          id: string
          order_id: string | null
          product_id: string
          streak: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          adherence_pct?: number
          current_day?: number
          id?: string
          order_id?: string | null
          product_id: string
          streak?: number
          user_id: string
        }
        Update: {
          activated_at?: string
          adherence_pct?: number
          current_day?: number
          id?: string
          order_id?: string | null
          product_id?: string
          streak?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_programs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_programs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      user_quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          completed_at: string
          id: string
          phase_id: string
          score: number
          total_questions: number
          user_id: string
          user_program_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          completed_at?: string
          id?: string
          phase_id: string
          score: number
          total_questions: number
          user_id: string
          user_program_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          completed_at?: string
          id?: string
          phase_id?: string
          score?: number
          total_questions?: number
          user_id?: string
          user_program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_quiz_attempts_phase_id_fkey"
            columns: ["phase_id"]
            isOneToOne: false
            referencedRelation: "program_phases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_quiz_attempts_user_program_id_fkey"
            columns: ["user_program_id"]
            isOneToOne: false
            referencedRelation: "user_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_subscriptions: {
        Row: {
          auto_renewing: boolean | null
          created_at: string
          current_period_end: string | null
          id: string
          plan_code: string
          platform: string
          product_id: string
          purchased_at: string
          revoked_at: string | null
          status: string
          store_subscription_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_renewing?: boolean | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_code: string
          platform: string
          product_id: string
          purchased_at?: string
          revoked_at?: string | null
          status?: string
          store_subscription_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renewing?: boolean | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_code?: string
          platform?: string
          product_id?: string
          purchased_at?: string
          revoked_at?: string | null
          status?: string
          store_subscription_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      voip_tokens: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      voucher_campaigns: {
        Row: {
          audience: string
          audience_contacts: string[]
          audience_product_id: string | null
          body: string
          body_en: string | null
          body_ms: string | null
          code: string
          created_at: string
          created_by: string | null
          destination: string
          discount_type: string
          discount_value: number
          enabled: boolean
          expires_at: string
          id: string
          item_ids: string[]
          market: string
          max_discount: number | null
          name: string
          processing_started_at: string | null
          recipient_count: number | null
          send_at: string | null
          sent_at: string | null
          starts_at: string
          status: string
          title: string
          title_en: string | null
          title_ms: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          audience: string
          audience_contacts?: string[]
          audience_product_id?: string | null
          body: string
          body_en?: string | null
          body_ms?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          destination?: string
          discount_type: string
          discount_value: number
          enabled?: boolean
          expires_at: string
          id?: string
          item_ids?: string[]
          market?: string
          max_discount?: number | null
          name: string
          processing_started_at?: string | null
          recipient_count?: number | null
          send_at?: string | null
          sent_at?: string | null
          starts_at?: string
          status?: string
          title: string
          title_en?: string | null
          title_ms?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          audience?: string
          audience_contacts?: string[]
          audience_product_id?: string | null
          body?: string
          body_en?: string | null
          body_ms?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          destination?: string
          discount_type?: string
          discount_value?: number
          enabled?: boolean
          expires_at?: string
          id?: string
          item_ids?: string[]
          market?: string
          max_discount?: number | null
          name?: string
          processing_started_at?: string | null
          recipient_count?: number | null
          send_at?: string | null
          sent_at?: string | null
          starts_at?: string
          status?: string
          title?: string
          title_en?: string | null
          title_ms?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      voucher_grants: {
        Row: {
          campaign_id: string
          created_at: string
          discount_amount: number | null
          id: string
          status: string
          used_at: string | null
          used_order_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          discount_amount?: number | null
          id?: string
          status?: string
          used_at?: string | null
          used_order_id?: string | null
          user_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          discount_amount?: number | null
          id?: string
          status?: string
          used_at?: string | null
          used_order_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voucher_grants_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "voucher_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_grants_used_order_id_fkey"
            columns: ["used_order_id"]
            isOneToOne: false
            referencedRelation: "app_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      water_logs: {
        Row: {
          cups_logged: number
          id: string
          log_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cups_logged?: number
          id?: string
          log_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cups_logged?: number
          id?: string
          log_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      web_access_contacts: {
        Row: {
          claimed_by_user_id: string | null
          created_at: string
          disabled: boolean
          email: string | null
          id: string
          phone: string | null
          roles: string[]
        }
        ComputedFields: never
        Insert: {
          claimed_by_user_id?: string | null
          created_at?: string
          disabled?: boolean
          email?: string | null
          id?: string
          phone?: string | null
          roles?: string[]
        }
        Update: {
          claimed_by_user_id?: string | null
          created_at?: string
          disabled?: boolean
          email?: string | null
          id?: string
          phone?: string | null
          roles?: string[]
        }
        Relationships: []
      }
      web_cau_hinh_bang: {
        Row: {
          bang: string
          cot_bo: string[]
          cot_chu: string | null
          cot_khoa: string[]
          cot_nhom: string | null
        }
        ComputedFields: never
        Insert: {
          bang: string
          cot_bo?: string[]
          cot_chu?: string | null
          cot_khoa?: string[]
          cot_nhom?: string | null
        }
        Update: {
          bang?: string
          cot_bo?: string[]
          cot_chu?: string | null
          cot_khoa?: string[]
          cot_nhom?: string | null
        }
        Relationships: []
      }
      web_thay_doi: {
        Row: {
          bang: string
          chu: string | null
          du_lieu: Json | null
          id: number
          khoa: string
          luc: string
          nhom: string | null
          op: string
        }
        ComputedFields: never
        Insert: {
          bang: string
          chu?: string | null
          du_lieu?: Json | null
          id?: never
          khoa: string
          luc?: string
          nhom?: string | null
          op: string
        }
        Update: {
          bang?: string
          chu?: string | null
          du_lieu?: Json | null
          id?: never
          khoa?: string
          luc?: string
          nhom?: string | null
          op?: string
        }
        Relationships: []
      }
      winback_notifications_sent: {
        Row: {
          id: string
          last_active_at: string
          milestone_days: number
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          last_active_at: string
          milestone_days: number
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: string
          last_active_at?: string
          milestone_days?: number
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "winback_notifications_sent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      ai_chat_thread_overview: {
        Row: {
          activation_phone: string | null
          avatar_url: string | null
          country: string | null
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          language: string | null
          last_attachment_path: string | null
          last_body: string | null
          last_deleted_at: string | null
          last_message_at: string | null
          last_sender_type: string | null
          user_id: string | null
          user_message_count: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      chat_thread_overview: {
        Row: {
          activation_phone: string | null
          avatar_url: string | null
          country: string | null
          created_at: string | null
          email: string | null
          full_name: string | null
          id: string | null
          language: string | null
          last_attachment_path: string | null
          last_body: string | null
          last_deleted_at: string | null
          last_message_at: string | null
          last_sender_type: string | null
          plan_code: string | null
          plan_name: string | null
          plan_rank: number | null
          unread_count: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      community_feed_ranked: {
        Row: {
          author_avatar_url: string | null
          author_id: string | null
          author_name: string | null
          comments_count: number | null
          created_at: string | null
          day_milestone: number | null
          hidden: boolean | null
          id: string | null
          image_url: string | null
          is_official: boolean | null
          likes_count: number | null
          media_feed_urls: string[] | null
          media_heights: number[] | null
          media_poster_urls: string[] | null
          media_thumbnail_urls: string[] | null
          media_urls: string[] | null
          media_widths: number[] | null
          notify_enabled: boolean | null
          phase_milestone: string | null
          pinned: boolean | null
          pinned_content: string | null
          pinned_content_malay: string | null
          pinned_content_us: string | null
          pinned_markets: string[] | null
          pinned_thumbnail_url: string | null
          pinned_thumbnail_url_malay: string | null
          pinned_thumbnail_url_us: string | null
          pinned_title: string | null
          pinned_title_malay: string | null
          pinned_title_us: string | null
          post_type: string | null
          progress_snapshot: Json | null
          rank_score: number | null
          saves_count: number | null
          seed_likes: number | null
          status: string | null
          tag: string | null
          target_markets: string[] | null
          text: string | null
          text_malay: string | null
          text_us: string | null
          title: string | null
          title_malay: string | null
          title_us: string | null
        }
        ComputedFields: never
        Insert: {
          author_avatar_url?: string | null
          author_id?: string | null
          author_name?: string | null
          comments_count?: number | null
          created_at?: string | null
          day_milestone?: number | null
          hidden?: boolean | null
          id?: string | null
          image_url?: string | null
          is_official?: boolean | null
          likes_count?: number | null
          media_feed_urls?: string[] | null
          media_heights?: number[] | null
          media_poster_urls?: string[] | null
          media_thumbnail_urls?: string[] | null
          media_urls?: string[] | null
          media_widths?: number[] | null
          notify_enabled?: boolean | null
          phase_milestone?: string | null
          pinned?: boolean | null
          pinned_content?: string | null
          pinned_content_malay?: string | null
          pinned_content_us?: string | null
          pinned_markets?: string[] | null
          pinned_thumbnail_url?: string | null
          pinned_thumbnail_url_malay?: string | null
          pinned_thumbnail_url_us?: string | null
          pinned_title?: string | null
          pinned_title_malay?: string | null
          pinned_title_us?: string | null
          post_type?: string | null
          progress_snapshot?: Json | null
          rank_score?: never
          saves_count?: number | null
          seed_likes?: number | null
          status?: string | null
          tag?: string | null
          target_markets?: string[] | null
          text?: string | null
          text_malay?: string | null
          text_us?: string | null
          title?: string | null
          title_malay?: string | null
          title_us?: string | null
        }
        Update: {
          author_avatar_url?: string | null
          author_id?: string | null
          author_name?: string | null
          comments_count?: number | null
          created_at?: string | null
          day_milestone?: number | null
          hidden?: boolean | null
          id?: string | null
          image_url?: string | null
          is_official?: boolean | null
          likes_count?: number | null
          media_feed_urls?: string[] | null
          media_heights?: number[] | null
          media_poster_urls?: string[] | null
          media_thumbnail_urls?: string[] | null
          media_urls?: string[] | null
          media_widths?: number[] | null
          notify_enabled?: boolean | null
          phase_milestone?: string | null
          pinned?: boolean | null
          pinned_content?: string | null
          pinned_content_malay?: string | null
          pinned_content_us?: string | null
          pinned_markets?: string[] | null
          pinned_thumbnail_url?: string | null
          pinned_thumbnail_url_malay?: string | null
          pinned_thumbnail_url_us?: string | null
          pinned_title?: string | null
          pinned_title_malay?: string | null
          pinned_title_us?: string | null
          post_type?: string | null
          progress_snapshot?: Json | null
          rank_score?: never
          saves_count?: number | null
          seed_likes?: number | null
          status?: string | null
          tag?: string | null
          target_markets?: string[] | null
          text?: string | null
          text_malay?: string | null
          text_us?: string | null
          title?: string | null
          title_malay?: string | null
          title_us?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      activate_order: {
        Args: { p_order_id: string }
        Returns: {
          product_id: string
          user_program_id: string
        }[]
      }
      activate_orders_by_contact: {
        Args: { p_email?: string; p_phone?: string }
        Returns: {
          product_id: string
          user_program_id: string
        }[]
      }
      activate_product_by_contact: {
        Args: { p_contact: string; p_product_id: string }
        Returns: {
          product_id: string
          product_name: string
        }[]
      }
      active_plan_code: { Args: Record<PropertyKey, never>; Returns: string }
      adherence_pct_for: {
        Args: { p_user_program_id: string }
        Returns: number
      }
      admin_adherence_parts: {
        Args: Record<PropertyKey, never>
        Returns: {
          days_done: number
          days_done_due: number
          days_due: number
          user_program_id: string
        }[]
      }
      admin_fetch_user_orders: {
        Args: { p_user_id: string }
        Returns: {
          activated_at: string
          order_date: string
          order_id: string
          order_status: string
          product_id: string
          product_name: string
        }[]
      }
      admin_grant_subscription: {
        Args: {
          p_months?: number
          p_note?: string
          p_plan_code: string
          p_user: string
        }
        Returns: {
          auto_renewing: boolean | null
          created_at: string
          current_period_end: string | null
          id: string
          plan_code: string
          platform: string
          product_id: string
          purchased_at: string
          revoked_at: string | null
          status: string
          store_subscription_id: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_revoke_subscription: {
        Args: { p_id: string }
        Returns: {
          auto_renewing: boolean | null
          created_at: string
          current_period_end: string | null
          id: string
          plan_code: string
          platform: string
          product_id: string
          purchased_at: string
          revoked_at: string | null
          status: string
          store_subscription_id: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_user_phase: {
        Args: { p_phase_id: string; p_user_program_id: string }
        Returns: undefined
      }
      admin_update_user_contact: {
        Args: { p_email: string; p_phone: string; p_user_id: string }
        Returns: undefined
      }
      ai_chat_daily_allowance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ai_chat_used_today: { Args: Record<PropertyKey, never>; Returns: number }
      ai_norm: { Args: { p: string }; Returns: string }
      answer_call: {
        Args: { p_call_id: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          appointment_id: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
          declined_by: string[]
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          holds_line: boolean
          id: string
          media: string
          room_name: string
          status: string
          thread_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_gift_voucher_to_order: {
        Args: { p_code: string; p_order: string }
        Returns: Json
      }
      apply_referral_to_order: { Args: { p_order: string }; Returns: Json }
      appointment_join_url: { Args: { p_id: string }; Returns: string }
      appointment_topic_vn: { Args: { p_topic: string }; Returns: string }
      appointment_when_vn: { Args: { p_at: string }; Returns: string }
      available_day_ids_for: {
        Args: { p_user_program_id: string }
        Returns: string[]
      }
      baseline_limits: {
        Args: Record<PropertyKey, never>
        Returns: {
          ai_chat_per_day: number
          call_minutes_per_month: number
          form_review_mb_per_month: number
        }[]
      }
      book_appointment: {
        Args: {
          p_note?: string
          p_slot_id: string
          p_starts_at?: string
          p_topic: string
        }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          ends_at: string
          id: string
          is_review: boolean
          note: string | null
          slot_id: string | null
          specialist_id: string
          staff_note: string | null
          staff_reminded_at: string | null
          starts_at: string
          status: string
          thread_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      call_answerer_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      call_minutes_allowance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      call_minutes_used_this_month: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cancel_appointment: {
        Args: { p_id: string; p_reason?: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          ends_at: string
          id: string
          is_review: boolean
          note: string | null
          slot_id: string | null
          specialist_id: string
          staff_note: string | null
          staff_reminded_at: string | null
          starts_at: string
          status: string
          thread_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      check_voucher_code: {
        Args: { p_code: string; p_item_id?: string; p_market?: string }
        Returns: Json
      }
      choose_referral_reward: {
        Args: {
          p_address?: string
          p_choice: string
          p_name?: string
          p_phone?: string
          p_voucher: string
        }
        Returns: Json
      }
      claim_coin_gift: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_day_coins: {
        Args: { p_program_day_id: string; p_user_program_id: string }
        Returns: number
      }
      claim_streak_coins: {
        Args: { p_milestone: number; p_user_program_id: string }
        Returns: number
      }
      claim_user_access_contact: {
        Args: { p_contact: string }
        Returns: {
          access_roles: string[]
          contact_type: string
          contact_value: string
          programs_granted: number
        }[]
      }
      coin_balance: { Args: Record<PropertyKey, never>; Returns: number }
      coin_days_done: { Args: { p_user_program_id: string }; Returns: number }
      coin_holders: {
        Args: { p_limit?: number }
        Returns: {
          balance: number
          days_claimed: number
          email: string
          full_name: string
          gift_claimed_at: string
          gift_fulfilled_at: string
          last_earned_at: string
          phone: string
          plan_code: string
          streak_claimed: number
          user_id: string
        }[]
      }
      coin_overview: { Args: { p_user_program_id?: string }; Returns: Json }
      coin_programme_eligible: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      complete_day: {
        Args: {
          p_pain_score: number
          p_program_day_id: string
          p_user_program_id: string
        }
        Returns: undefined
      }
      complete_form_review: {
        Args: { p_reply_message_id?: string; p_review_id: string }
        Returns: {
          clip_deleted_at: string | null
          created_at: string
          day_label: string | null
          day_number: number | null
          id: string
          message_id: string
          program_day_id: string | null
          reply_message_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          thread_id: string
          user_id: string
          user_program_id: string | null
          video_bytes: number | null
        }
        SetofOptions: {
          from: "*"
          to: "form_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      contains_unsafe_community_content: {
        Args: { p_text: string }
        Returns: boolean
      }
      create_community_comment: {
        Args: {
          p_image_url?: string
          p_parent_comment_id?: string
          p_post_id: string
          p_text: string
        }
        Returns: string
      }
      create_inactivity_notification: {
        Args: {
          p_body: string
          p_inactive_days: number
          p_title: string
          p_user_id: string
        }
        Returns: string
      }
      create_official_community_post: {
        Args: {
          p_notify?: boolean
          p_target_markets?: string[]
          p_text: string
          p_text_malay?: string
          p_text_us?: string
          p_title: string
          p_title_malay?: string
          p_title_us?: string
        }
        Returns: string
      }
      cron_secret_matches: {
        Args: { p_name: string; p_value: string }
        Returns: boolean
      }
      current_web_roles: { Args: Record<PropertyKey, never>; Returns: string[] }
      days_with_exercise_reference: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      delete_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      end_call: {
        Args: { p_call_id: string; p_reason?: string; p_status?: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          appointment_id: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
          declined_by: string[]
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          holds_line: boolean
          id: string
          media: string
          room_name: string
          status: string
          thread_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      enqueue_order_activation_contacts: {
        Args: { p_order_id: string }
        Returns: number
      }
      ensure_referral_code: { Args: { p_user: string }; Returns: string }
      expire_stale_calls: { Args: Record<PropertyKey, never>; Returns: number }
      fill_appointment_slots: { Args: { p_days?: number }; Returns: number }
      form_review_max_pending: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      form_review_mb_allowance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      form_review_mb_used_this_month: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      form_review_monthly_allowance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      format_community_notification: {
        Args: {
          p_actor_name: string
          p_group_count: number
          p_language: string
          p_preview: string
          p_second_actor_name: string
          p_type: string
        }
        Returns: {
          body: string
          push_body: string
          push_title: string
          title: string
        }[]
      }
      fulfil_coin_gift: {
        Args: { p_note?: string; p_user: string }
        Returns: {
          balance_at_claim: number
          claimed_at: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          note: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "coin_gift_claims"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_community_highlights: {
        Args: { p_limit?: number }
        Returns: {
          avatar_url: string
          checked_in_today: boolean
          completed_days: number
          current_streak: number
          full_name: string
          missed_days: number
          today_mood: string
          user_id: string
        }[]
      }
      get_community_profile: {
        Args: { p_user_id: string }
        Returns: {
          avatar_url: string
          completed_days: number
          completed_programs: number
          current_streak: number
          full_name: string
          posts_count: number
          user_id: string
        }[]
      }
      get_default_product_for_contact: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_my_check_in_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_in_date: string
          checked_in: boolean
          day_number: number
          mood: string
          post_id: string
          shared: boolean
        }[]
      }
      get_winback_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_active_at: string
          milestone_days: number
          user_id: string
        }[]
      }
      grant_referral_purchase_reward: {
        Args: { p_note: string; p_referral: string }
        Returns: undefined
      }
      grant_voucher_campaign: { Args: { p_id: string }; Returns: Json }
      handle_staff_alert: {
        Args: { p_id: string }
        Returns: {
          body: string | null
          created_at: string
          customer_id: string | null
          dedupe_key: string
          event_count: number
          form_review_id: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          last_event_at: string
          subscription_id: string | null
          thread_id: string | null
          title: string
        }
        SetofOptions: {
          from: "*"
          to: "staff_alerts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_paid_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_call_answerer: { Args: Record<PropertyKey, never>; Returns: boolean }
      lesson_required_watch_sec: {
        Args: { p_duration_sec: number }
        Returns: number
      }
      lesson_watch_customers: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_product_id?: string
          p_search?: string
          p_since?: string
        }
        Returns: {
          activated_at: string
          avg_pct: number
          calendar_day: number
          contact: string
          full_name: string
          last_watched_at: string
          lessons_available: number
          lessons_completed: number
          lessons_opened: number
          per_day: Json
          total_count: number
          user_id: string
          watched_sec: number
        }[]
      }
      lesson_watch_dropoff: {
        Args: { p_program_day_id: string; p_since?: string }
        Returns: {
          minute: number
          total: number
          viewers: number
        }[]
      }
      lesson_watch_overview: {
        Args: { p_product_id?: string; p_since?: string }
        Returns: {
          avg_pct: number
          avg_sessions: number
          avg_watched_sec: number
          completed: number
          day_number: number
          duration_sec: number
          eligible: number
          program_day_id: string
          reached_50: number
          reached_90: number
          viewers: number
        }[]
      }
      live_appointment_for: {
        Args: { p_user: string }
        Returns: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          ends_at: string
          id: string
          is_review: boolean
          note: string | null
          slot_id: string | null
          specialist_id: string
          staff_note: string | null
          staff_reminded_at: string | null
          starts_at: string
          status: string
          thread_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_call_to_thread: {
        Args: {
          p_call: Omit<
            Database["public"]["Tables"]["calls"]["Row"],
            Database["public"]["Tables"]["calls"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      lookup_order: {
        Args: { p_email?: string; p_phone?: string }
        Returns: {
          order_id: string
          order_status: string
          product_id: string
          product_name: string
        }[]
      }
      lookup_order_by_code: {
        Args: { p_code: string }
        Returns: {
          order_id: string
          order_status: string
          product_id: string
          product_name: string
        }[]
      }
      lookup_web_access_contact: {
        Args: { p_email?: string; p_phone?: string }
        Returns: string[]
      }
      mark_day_watched: {
        Args: { p_program_day_id: string; p_user_program_id: string }
        Returns: boolean
      }
      my_appointments: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancel_reason: string
          cancelled_by: string
          ends_at: string
          has_room: boolean
          id: string
          is_review: boolean
          note: string
          specialist_name: string
          specialist_title: string
          starts_at: string
          status: string
          topic: string
        }[]
      }
      my_referral: { Args: Record<PropertyKey, never>; Returns: Json }
      my_vouchers: { Args: Record<PropertyKey, never>; Returns: Json }
      normalize_phone_e164: {
        Args: { p_default_cc?: string; p_phone: string }
        Returns: string
      }
      normalize_phone_vn: { Args: { p_phone: string }; Returns: string }
      notification_copy: {
        Args: { p_key: string; p_language: string; p_n?: number }
        Returns: {
          body: string
          title: string
        }[]
      }
      open_appointment_slots: {
        Args: { p_days?: number }
        Returns: {
          ends_at: string
          slot_id: string
          specialist_name: string
          specialist_title: string
          starts_at: string
        }[]
      }
      open_appointment_slots_for: {
        Args: {
          p_from: string
          p_gap_minutes?: number
          p_minutes?: number
          p_specialist: string
          p_to: string
        }
        Returns: number
      }
      plan_code_for: { Args: { p_user: string }; Returns: string }
      product_order_count: { Args: { p_product_id: string }; Returns: number }
      profile_language: { Args: { p_user_id: string }; Returns: string }
      provision_product_for_user: {
        Args: { p_product_id: string; p_user_id: string }
        Returns: undefined
      }
      raise_staff_alert: {
        Args: {
          p_body: string
          p_customer: string
          p_dedupe_key: string
          p_form_review?: string
          p_kind: string
          p_subscription?: string
          p_thread?: string
          p_title: string
        }
        Returns: undefined
      }
      record_ai_voice_command: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      record_app_popup_event: {
        Args: { p_kind: string; p_popup_id: string }
        Returns: undefined
      }
      record_day_video_watch: {
        Args: {
          p_buckets: number[]
          p_duration_sec: number
          p_new_session?: boolean
          p_playback_id: string
          p_position_sec: number
          p_program_day_id: string
          p_user_program_id: string
        }
        Returns: Json
      }
      record_local_reminder_notification: {
        Args: { p_body: string; p_destination?: string; p_title: string }
        Returns: string
      }
      record_referral_click: {
        Args: { p_code: string; p_ip_hash: string }
        Returns: undefined
      }
      referral_amount: {
        Args: { p_key: string; p_market: string }
        Returns: number
      }
      referral_config_amount: { Args: { p_key: string }; Returns: number }
      referral_on_signin: {
        Args: { p_code?: string; p_device_id: string; p_platform?: string }
        Returns: Json
      }
      referral_redeem_block: { Args: { p_user: string }; Returns: string }
      register_push_token: {
        Args: { p_device?: string; p_token: string }
        Returns: undefined
      }
      register_voip_token: { Args: { p_token: string }; Returns: undefined }
      remind_staff_of_upcoming_appointments: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_form_review: {
        Args: {
          p_day_label?: string
          p_day_number?: number
          p_message_id: string
          p_program_day_id?: string
          p_thread_id: string
          p_user_program_id?: string
        }
        Returns: {
          clip_deleted_at: string | null
          created_at: string
          day_label: string | null
          day_number: number | null
          id: string
          message_id: string
          program_day_id: string | null
          reply_message_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          thread_id: string
          user_id: string
          user_program_id: string | null
          video_bytes: number | null
        }
        SetofOptions: {
          from: "*"
          to: "form_reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_ip_hash: { Args: Record<PropertyKey, never>; Returns: string }
      resolve_thera_login_email: {
        Args: { p_username: string }
        Returns: string
      }
      roadmap_readiness: {
        Args: { p_product_id: string }
        Returns: {
          days_with_video: number
          duplicate_days: number[]
          market: string
          missing_days: number[]
          total_days: number
        }[]
      }
      roadmap_ready_copy: {
        Args: { p_language: string; p_product_name: string }
        Returns: {
          body: string
          title: string
        }[]
      }
      search_ai_knowledge: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          body: string
          id: string
          score: number
          title: string
        }[]
      }
      set_official_post_pinned: {
        Args: {
          p_content?: string
          p_content_malay?: string
          p_content_us?: string
          p_markets?: string[]
          p_pinned: boolean
          p_post_id: string
          p_thumbnail_url?: string
          p_thumbnail_url_malay?: string
          p_thumbnail_url_us?: string
          p_title?: string
          p_title_malay?: string
          p_title_us?: string
        }
        Returns: undefined
      }
      staff_app_popups: { Args: Record<PropertyKey, never>; Returns: Json[] }
      staff_delete_app_popup: { Args: { p_id: string }; Returns: undefined }
      staff_delete_voucher_campaign: {
        Args: { p_id: string }
        Returns: undefined
      }
      staff_preview_voucher_audience: { Args: { p: Json }; Returns: number }
      staff_save_app_popup: {
        Args: { p: Json }
        Returns: {
          audience: string
          body: string | null
          created_at: string
          cta_label: string | null
          enabled: boolean
          ends_at: string
          frequency: string
          id: string
          image_aspect: number | null
          image_url: string | null
          layout: string
          link_kind: string
          link_target: string | null
          market: string
          name: string
          priority: number
          starts_at: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_popups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_save_store_campaign: {
        Args: { p: Json }
        Returns: {
          created_at: string
          enabled: boolean
          ends_at: string
          id: string
          items: NonNullable<Json>
          market: string
          popup_body: string | null
          popup_cta: string
          popup_eyebrow: string | null
          popup_image_url: string | null
          popup_note: string | null
          popup_title: string
          price_label: string
          roadmap_from_day: number
          show_roadmap: boolean
          show_store_popup: boolean
          show_store_tag: boolean
          starts_at: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "store_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_save_voucher_campaign: {
        Args: { p: Json }
        Returns: {
          audience: string
          audience_contacts: string[]
          audience_product_id: string | null
          body: string
          body_en: string | null
          body_ms: string | null
          code: string
          created_at: string
          created_by: string | null
          destination: string
          discount_type: string
          discount_value: number
          enabled: boolean
          expires_at: string
          id: string
          item_ids: string[]
          market: string
          max_discount: number | null
          name: string
          processing_started_at: string | null
          recipient_count: number | null
          send_at: string | null
          sent_at: string | null
          starts_at: string
          status: string
          title: string
          title_en: string | null
          title_ms: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "voucher_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_set_app_popup_enabled: {
        Args: { p_enabled: boolean; p_id: string }
        Returns: {
          audience: string
          body: string | null
          created_at: string
          cta_label: string | null
          enabled: boolean
          ends_at: string
          frequency: string
          id: string
          image_aspect: number | null
          image_url: string | null
          layout: string
          link_kind: string
          link_target: string | null
          market: string
          name: string
          priority: number
          starts_at: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_popups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_set_store_campaign_enabled: {
        Args: { p_enabled: boolean; p_id: string }
        Returns: {
          created_at: string
          enabled: boolean
          ends_at: string
          id: string
          items: NonNullable<Json>
          market: string
          popup_body: string | null
          popup_cta: string
          popup_eyebrow: string | null
          popup_image_url: string | null
          popup_note: string | null
          popup_title: string
          price_label: string
          roadmap_from_day: number
          show_roadmap: boolean
          show_store_popup: boolean
          show_store_tag: boolean
          starts_at: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "store_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_set_voucher_campaign_enabled: {
        Args: { p_enabled: boolean; p_id: string }
        Returns: {
          audience: string
          audience_contacts: string[]
          audience_product_id: string | null
          body: string
          body_en: string | null
          body_ms: string | null
          code: string
          created_at: string
          created_by: string | null
          destination: string
          discount_type: string
          discount_value: number
          enabled: boolean
          expires_at: string
          id: string
          item_ids: string[]
          market: string
          max_discount: number | null
          name: string
          processing_started_at: string | null
          recipient_count: number | null
          send_at: string | null
          sent_at: string | null
          starts_at: string
          status: string
          title: string
          title_en: string | null
          title_ms: string | null
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "voucher_campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_store_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          enabled: boolean
          ends_at: string
          id: string
          items: NonNullable<Json>
          market: string
          popup_body: string | null
          popup_cta: string
          popup_eyebrow: string | null
          popup_image_url: string | null
          popup_note: string | null
          popup_title: string
          price_label: string
          roadmap_from_day: number
          show_roadmap: boolean
          show_store_popup: boolean
          show_store_tag: boolean
          starts_at: string
          updated_at: string
          updated_by: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "store_campaigns"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      staff_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      staff_voucher_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      start_call: {
        Args: { p_callee_id?: string; p_media?: string; p_thread_id?: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          appointment_id: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
          declined_by: string[]
          duration_seconds: number | null
          end_reason: string | null
          ended_at: string | null
          holds_line: boolean
          id: string
          media: string
          room_name: string
          status: string
          thread_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "calls"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_campaign_staff_guard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      submit_daily_check_in: {
        Args: { p_mood: string; p_share?: boolean }
        Returns: {
          check_in_date: string
          day_number: number
          mood: string
          post_id: string
          shared: boolean
        }[]
      }
      subscription_holders: {
        Args: { p_limit?: number }
        Returns: {
          auto_renewing: boolean
          billing_type: string
          current_period_end: string
          email: string
          full_name: string
          is_live: boolean
          phone: string
          plan_code: string
          plan_name: string
          platform: string
          price_amount_vnd: number
          product_id: string
          purchased_at: string
          revoked_at: string
          status: string
          store_subscription_id: string
          subscription_id: string
          user_id: string
        }[]
      }
      subscription_ops_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      suggested_reminder_hour: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      touch_last_login: { Args: Record<PropertyKey, never>; Returns: undefined }
      trial_funnel_overview: {
        Args: { p_since?: string }
        Returns: {
          people: number
          step: string
        }[]
      }
      truncate_with_ellipsis: {
        Args: { p_max: number; p_text: string }
        Returns: string
      }
      username_is_wellformed: { Args: { p_username: string }; Returns: boolean }
      vnd: { Args: { p_amount: number }; Returns: string }
      voip_tokens_for: { Args: { p_user_ids: string[] }; Returns: string[] }
      voucher_admin_guard: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      voucher_audience: {
        Args: {
          p_audience: string
          p_contacts: string[]
          p_market: string
          p_product: string
        }
        Returns: {
          user_id: string
        }[]
      }
      voucher_check_for: {
        Args: {
          p_code: string
          p_item_id?: string
          p_market: string
          p_user: string
        }
        Returns: Json
      }
      voucher_contact_key: { Args: { p_contact: string }; Returns: string }
      voucher_discount: {
        Args: {
          p_market: string
          p_max: number
          p_subtotal: number
          p_type: string
          p_value: number
        }
        Returns: number
      }
      voucher_items: { Args: { p_ids: string[] }; Returns: Json }
      web_ghi_ho: { Args: { p_lenh: Json }; Returns: Json }
      web_keo: { Args: { p_gioi_han?: number; p_tu: number }; Returns: Json }
      web_khoa_cua: { Args: { p_cot: string[]; p_dong: Json }; Returns: string }
      web_nap_lai: { Args: { p_bang: string }; Returns: number }
      weekly_progress_for: { Args: { p_user: string }; Returns: Json }
      weekly_report_candidates: {
        Args: Record<PropertyKey, never>
        Returns: string[]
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
