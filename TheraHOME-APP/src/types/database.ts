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
          evidence: Json
          from_value: string
          id: string
          kind: string
          reason: string
          status: string
          target: string
          title: string
          to_value: string
        }
        Insert: {
          agent: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          evidence?: Json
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
          evidence?: Json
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
          by_product: Json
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
        Insert: {
          avg_order_value_vnd: number
          by_product?: Json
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
          by_product?: Json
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
      ai_prompts: {
        Row: {
          id: boolean
          system_prompt: string
          updated_at: string
          updated_by: string | null
        }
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
      app_config: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value_en: string | null
          value_ms: string | null
          value_vi: string | null
        }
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
          props: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          name: string
          props?: Json
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: never
          name?: string
          props?: Json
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
          staff_note: string | null
          status: string
          store_item_id: string | null
          thread_id: string | null
          total_amount: number
          unit_price: number
          updated_at: string
          user_id: string
        }
        Insert: {
          address: string
          created_at?: string
          customer_name: string
          discount_percent?: number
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
          staff_note?: string | null
          status?: string
          store_item_id?: string | null
          thread_id?: string | null
          total_amount: number
          unit_price: number
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string
          created_at?: string
          customer_name?: string
          discount_percent?: number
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
          staff_note?: string | null
          status?: string
          store_item_id?: string | null
          thread_id?: string | null
          total_amount?: number
          unit_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_orders_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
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
        ]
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
          starts_at: string
          status: string
          thread_id: string | null
          topic: string
          updated_at: string
          user_id: string
        }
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
          callee_id: string | null
          caller_id: string
          created_at: string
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
        Insert: {
          answered_at?: string | null
          answered_by?: string | null
          callee_id?: string | null
          caller_id: string
          created_at?: string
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
          callee_id?: string | null
          caller_id?: string
          created_at?: string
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
          config: Json
          created_at: string
          id: string
          program_day_id: string
          published: boolean
          track: Json | null
          updated_at: string
          version: number
        }
        Insert: {
          clip_path?: string | null
          config?: Json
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
          config?: Json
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
        }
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
          translations: Json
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
          translations?: Json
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
          translations?: Json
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
          intake_answers: Json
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
          intake_answers?: Json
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
          intake_answers?: Json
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
          content: Json
          created_at: string
          id: string
          phase_id: string
          sort_order: number
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          phase_id: string
          sort_order?: number
        }
        Update: {
          content?: Json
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
      site_content: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      specialists: {
        Row: {
          active: boolean
          created_at: string
          display_name: string
          meet_url: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          display_name: string
          meet_url?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          display_name?: string
          meet_url?: string | null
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
          items: Json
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
        Insert: {
          created_at?: string
          enabled?: boolean
          ends_at: string
          id: string
          items?: Json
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
          items?: Json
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
          preview_url: string | null
          price_text: string
          product_id: string | null
          sort_order: number
        }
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
          features: Json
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
          features?: Json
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
          features?: Json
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
      trial_progress: {
        Row: {
          baseline_answers: Json | null
          baseline_score: number | null
          completed_at: string | null
          day_log: Json
          final_answers: Json | null
          final_score: number | null
          product_id: string
          started_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          baseline_answers?: Json | null
          baseline_score?: number | null
          completed_at?: string | null
          day_log?: Json
          final_answers?: Json | null
          final_score?: number | null
          product_id?: string
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          baseline_answers?: Json | null
          baseline_score?: number | null
          completed_at?: string | null
          day_log?: Json
          final_answers?: Json | null
          final_score?: number | null
          product_id?: string
          started_at?: string
          updated_at?: string
          user_id?: string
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
      user_program_days: {
        Row: {
          completed_at: string | null
          id: string
          program_day_id: string
          status: string
          user_program_id: string
        }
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
          answers: Json
          completed_at: string
          id: string
          phase_id: string
          score: number
          total_questions: number
          user_id: string
          user_program_id: string
        }
        Insert: {
          answers?: Json
          completed_at?: string
          id?: string
          phase_id: string
          score: number
          total_questions: number
          user_id: string
          user_program_id: string
        }
        Update: {
          answers?: Json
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
      water_logs: {
        Row: {
          cups_logged: number
          id: string
          log_date: string
          updated_at: string
          user_id: string
        }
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
      winback_notifications_sent: {
        Row: {
          id: string
          last_active_at: string
          milestone_days: number
          sent_at: string
          user_id: string
        }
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
      chat_thread_overview: {
        Row: {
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
      active_plan_code: { Args: never; Returns: string }
      adherence_pct_for: {
        Args: { p_user_program_id: string }
        Returns: number
      }
      admin_adherence_parts: {
        Args: never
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
      ai_chat_daily_allowance: { Args: never; Returns: number }
      ai_chat_used_today: { Args: never; Returns: number }
      answer_call: {
        Args: { p_call_id: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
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
      appointment_join_url: { Args: { p_id: string }; Returns: string }
      appointment_topic_vn: { Args: { p_topic: string }; Returns: string }
      appointment_when_vn: { Args: { p_at: string }; Returns: string }
      available_day_ids_for: {
        Args: { p_user_program_id: string }
        Returns: string[]
      }
      my_referral: { Args: never; Returns: Json }
      referral_on_signin: { Args: { p_device_id: string; p_platform?: string; p_code?: string }; Returns: Json }
      choose_referral_reward: {
        Args: { p_voucher: string; p_choice: string; p_name?: string; p_phone?: string; p_address?: string }
        Returns: Json
      }
      baseline_limits: {
        Args: never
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
      call_minutes_allowance: { Args: never; Returns: number }
      call_minutes_used_this_month: { Args: never; Returns: number }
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
      claim_coin_gift: { Args: never; Returns: Json }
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
      coin_balance: { Args: never; Returns: number }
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
      coin_programme_eligible: { Args: never; Returns: boolean }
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
      current_web_roles: { Args: never; Returns: string[] }
      days_with_exercise_reference: { Args: never; Returns: string[] }
      delete_account: { Args: never; Returns: undefined }
      end_call: {
        Args: { p_call_id: string; p_reason?: string; p_status?: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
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
      expire_stale_calls: { Args: never; Returns: number }
      form_review_max_pending: { Args: never; Returns: number }
      form_review_mb_allowance: { Args: never; Returns: number }
      form_review_mb_used_this_month: { Args: never; Returns: number }
      form_review_monthly_allowance: { Args: never; Returns: number }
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
      get_default_product_for_contact: { Args: never; Returns: string }
      get_my_check_in_today: {
        Args: never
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
        Args: never
        Returns: {
          last_active_at: string
          milestone_days: number
          user_id: string
        }[]
      }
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
      has_paid_access: { Args: never; Returns: boolean }
      log_call_to_thread: {
        Args: { p_call: Database["public"]["Tables"]["calls"]["Row"] }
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
        Args: never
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
      register_push_token: {
        Args: { p_device?: string; p_token: string }
        Returns: undefined
      }
      register_voip_token: { Args: { p_token: string }; Returns: undefined }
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
      staff_user_ids: { Args: never; Returns: string[] }
      start_call: {
        Args: { p_callee_id?: string; p_media?: string; p_thread_id?: string }
        Returns: {
          answered_at: string | null
          answered_by: string | null
          callee_id: string | null
          caller_id: string
          created_at: string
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
      subscription_ops_overview: { Args: never; Returns: Json }
      suggested_reminder_hour: { Args: never; Returns: number }
      touch_last_login: { Args: never; Returns: undefined }
      truncate_with_ellipsis: {
        Args: { p_max: number; p_text: string }
        Returns: string
      }
      username_is_wellformed: { Args: { p_username: string }; Returns: boolean }
      voip_tokens_for: { Args: { p_user_ids: string[] }; Returns: string[] }
      weekly_progress_for: { Args: { p_user: string }; Returns: Json }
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
