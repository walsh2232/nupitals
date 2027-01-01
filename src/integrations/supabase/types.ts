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
      contact_submissions: {
        Row: {
          created_at: string
          email: string
          first_name: string
          id: string
          imported_at: string | null
          last_name: string
          mailing_address: string
          phone: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          first_name: string
          id?: string
          imported_at?: string | null
          last_name: string
          mailing_address: string
          phone: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          imported_at?: string | null
          last_name?: string
          mailing_address?: string
          phone?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_submissions_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      event_checkins: {
        Row: {
          arrived_at: string | null
          event_id: string
          guest_id: string
          revision: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          event_id: string
          guest_id: string
          revision: number
          wedding_id: string
        }
        Update: {
          arrived_at?: string | null
          event_id?: string
          guest_id?: string
          revision?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_checkins_event_id_wedding_id_fkey"
            columns: ["event_id", "wedding_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id", "wedding_id"]
          },
          {
            foreignKeyName: "event_checkins_guest_id_wedding_id_fkey"
            columns: ["guest_id", "wedding_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id", "wedding_id"]
          },
          {
            foreignKeyName: "event_checkins_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      event_invites: {
        Row: {
          event_id: string
          guest_id: string
          id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          guest_id: string
          id?: string
          wedding_id: string
        }
        Update: {
          event_id?: string
          guest_id?: string
          id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_invites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_invites_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          address: string
          created_at: string
          description: string
          id: string
          invite_all: boolean
          meal_options: string[]
          name: string
          position: number
          starts_at: string | null
          venue: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          description?: string
          id?: string
          invite_all?: boolean
          meal_options?: string[]
          name: string
          position?: number
          starts_at?: string | null
          venue?: string
          wedding_id: string
        }
        Update: {
          address?: string
          created_at?: string
          description?: string
          id?: string
          invite_all?: boolean
          meal_options?: string[]
          name?: string
          position?: number
          starts_at?: string | null
          venue?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      gifts: {
        Row: {
          amount_cents: number | null
          cancel_token: string
          created_at: string
          giver_email: string
          giver_name: string
          id: string
          item_id: string | null
          kind: string
          message: string
          quantity: number
          received_at: string | null
          source: string
          thank_you_draft: string
          thanked_at: string | null
          title: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          cancel_token?: string
          created_at?: string
          giver_email?: string
          giver_name: string
          id?: string
          item_id?: string | null
          kind: string
          message?: string
          quantity?: number
          received_at?: string | null
          source?: string
          thank_you_draft?: string
          thanked_at?: string | null
          title: string
          wedding_id: string
        }
        Update: {
          amount_cents?: number | null
          cancel_token?: string
          created_at?: string
          giver_email?: string
          giver_name?: string
          id?: string
          item_id?: string | null
          kind?: string
          message?: string
          quantity?: number
          received_at?: string | null
          source?: string
          thank_you_draft?: string
          thanked_at?: string | null
          title?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gifts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "registry_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gifts_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_posts: {
        Row: {
          artist: string
          body: string
          created_at: string
          id: string
          kind: string
          name: string
          photo_path: string | null
          status: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          artist?: string
          body?: string
          created_at?: string
          id?: string
          kind: string
          name: string
          photo_path?: string | null
          status?: string
          wedding_id: string
        }
        Update: {
          artist?: string
          body?: string
          created_at?: string
          id?: string
          kind?: string
          name?: string
          photo_path?: string | null
          status?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_posts_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          created_at: string
          dietary: string
          email: string | null
          first_name: string
          household_id: string
          id: string
          is_child: boolean
          is_plus_one: boolean
          last_name: string
          tags: string[]
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dietary?: string
          email?: string | null
          first_name?: string
          household_id: string
          id?: string
          is_child?: boolean
          is_plus_one?: boolean
          last_name?: string
          tags?: string[]
          wedding_id: string
        }
        Update: {
          created_at?: string
          dietary?: string
          email?: string | null
          first_name?: string
          household_id?: string
          id?: string
          is_child?: boolean
          is_plus_one?: boolean
          last_name?: string
          tags?: string[]
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guests_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guests_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          created_at: string
          id: string
          link_opened_at: string | null
          name: string
          note: string
          responded_at: string | null
          rsvp_token: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          link_opened_at?: string | null
          name: string
          note?: string
          responded_at?: string | null
          rsvp_token?: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link_opened_at?: string | null
          name?: string
          note?: string
          responded_at?: string | null
          rsvp_token?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      message_recipients: {
        Row: {
          created_at: string
          email: string | null
          household_id: string
          id: string
          message_id: string
          shared_at: string | null
          status: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          household_id: string
          id?: string
          message_id: string
          shared_at?: string | null
          status?: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          household_id?: string
          id?: string
          message_id?: string
          shared_at?: string | null
          status?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_recipients_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_recipients_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_recipients_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          audience: string
          body: string
          created_at: string
          created_by: string
          id: string
          kind: string
          subject: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          kind: string
          subject: string
          wedding_id: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          subject?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_payments: {
        Row: {
          amount_cents: number
          expense_id: string
          expense_kind: string | null
          id: string
          note: string
          paid_on: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          expense_id: string
          expense_kind?: never
          id?: string
          note?: string
          paid_on: string
          wedding_id: string
        }
        Update: {
          amount_cents?: number
          expense_id?: string
          expense_kind?: never
          id?: string
          note?: string
          paid_on?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_payments_wedding_id_expense_id_expense_kind_fkey"
            columns: ["wedding_id", "expense_id", "expense_kind"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["wedding_id", "id", "kind"]
          },
          {
            foreignKeyName: "plan_payments_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          actual_cents: number | null
          category: string
          done: boolean
          due_date: string | null
          email: string
          estimate_cents: number | null
          id: string
          kind: string
          location: string
          notes: string
          owner_name: string
          phone: string
          starter_key: string | null
          starts_at: string | null
          title: string
          vendor_status: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          actual_cents?: number | null
          category?: string
          done?: boolean
          due_date?: string | null
          email?: string
          estimate_cents?: number | null
          id?: string
          kind: string
          location?: string
          notes?: string
          owner_name?: string
          phone?: string
          starter_key?: string | null
          starts_at?: string | null
          title: string
          vendor_status?: string
          wedding_id: string
        }
        Update: {
          actual_cents?: number | null
          category?: string
          done?: boolean
          due_date?: string | null
          email?: string
          estimate_cents?: number | null
          id?: string
          kind?: string
          location?: string
          notes?: string
          owner_name?: string
          phone?: string
          starter_key?: string | null
          starts_at?: string | null
          title?: string
          vendor_status?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plans_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
        }
        Relationships: []
      }
      registry_items: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: string
          payment_note: string
          photo_path: string | null
          position: number
          price_cents: number | null
          quantity: number
          title: string
          url: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          kind: string
          payment_note?: string
          photo_path?: string | null
          position?: number
          price_cents?: number | null
          quantity?: number
          title: string
          url?: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          payment_note?: string
          photo_path?: string | null
          position?: number
          price_cents?: number | null
          quantity?: number
          title?: string
          url?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registry_items_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      rsvp_answers: {
        Row: {
          answer: string
          household_id: string
          id: string
          question_id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: string
          household_id: string
          id?: string
          question_id: string
          wedding_id: string
        }
        Update: {
          answer?: string
          household_id?: string
          id?: string
          question_id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rsvp_answers_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rsvp_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "rsvp_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rsvp_answers_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      rsvp_followups: {
        Row: {
          body: string
          due_at: string
          id: string
          prepared_at: string | null
          subject: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          due_at: string
          id?: string
          prepared_at?: string | null
          subject: string
          wedding_id: string
        }
        Update: {
          body?: string
          due_at?: string
          id?: string
          prepared_at?: string | null
          subject?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rsvp_followups_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      rsvp_questions: {
        Row: {
          audience: string
          id: string
          position: number
          prompt: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          id?: string
          position?: number
          prompt: string
          wedding_id: string
        }
        Update: {
          audience?: string
          id?: string
          position?: number
          prompt?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rsvp_questions_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      rsvp_responses: {
        Row: {
          event_id: string
          guest_id: string
          id: string
          meal_choice: string | null
          response: string
          updated_at: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          guest_id: string
          id?: string
          meal_choice?: string | null
          response: string
          updated_at?: string
          wedding_id: string
        }
        Update: {
          event_id?: string
          guest_id?: string
          id?: string
          meal_choice?: string | null
          response?: string
          updated_at?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rsvp_responses_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rsvp_responses_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rsvp_responses_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      seat_assignments: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          table_id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guest_id: string
          id?: string
          table_id: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          table_id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seat_assignments_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: true
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seat_assignments_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "seating_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seat_assignments_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      seating_tables: {
        Row: {
          capacity: number
          created_at: string
          id: string
          name: string
          position: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number
          created_at?: string
          id?: string
          name: string
          position?: number
          wedding_id: string
        }
        Update: {
          capacity?: number
          created_at?: string
          id?: string
          name?: string
          position?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seating_tables_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      site_pages: {
        Row: {
          content: NonNullable<Json>
          id: string
          position: number
          title: string
          type: string
          visible: boolean
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          id?: string
          position?: number
          title: string
          type: string
          visible?: boolean
          wedding_id: string
        }
        Update: {
          content?: NonNullable<Json>
          id?: string
          position?: number
          title?: string
          type?: string
          visible?: boolean
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_pages_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      site_views: {
        Row: {
          day: string
          page: string
          views: number
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          page: string
          views?: number
          wedding_id: string
        }
        Update: {
          day?: string
          page?: string
          views?: number
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_views_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendor_quotes: {
        Row: {
          currency: string
          expires_on: string | null
          id: string
          inclusions: string
          name: string
          price_cents: number
          reference_url: string
          selected: boolean
          status: string
          vendor_id: string
          vendor_kind: string | null
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          currency: string
          expires_on?: string | null
          id?: string
          inclusions?: string
          name: string
          price_cents: number
          reference_url?: string
          selected?: boolean
          status?: string
          vendor_id: string
          vendor_kind?: never
          wedding_id: string
        }
        Update: {
          currency?: string
          expires_on?: string | null
          id?: string
          inclusions?: string
          name?: string
          price_cents?: number
          reference_url?: string
          selected?: boolean
          status?: string
          vendor_id?: string
          vendor_kind?: never
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_quotes_currency_fkey"
            columns: ["wedding_id", "currency"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id", "currency"]
          },
          {
            foreignKeyName: "vendor_quotes_wedding_id_vendor_id_vendor_kind_fkey"
            columns: ["wedding_id", "vendor_id", "vendor_kind"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["wedding_id", "id", "kind"]
          },
        ]
      }
      wedding_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          token: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          id?: string
          token?: string
          wedding_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          id?: string
          token?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_invites_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_members: {
        Row: {
          created_at: string
          user_id: string
          wedding_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          wedding_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
          wedding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wedding_members_wedding_id_fkey"
            columns: ["wedding_id"]
            isOneToOne: false
            referencedRelation: "weddings"
            referencedColumns: ["id"]
          },
        ]
      }
      weddings: {
        Row: {
          accent: string
          budget_cents: number | null
          created_at: string
          created_by: string
          currency: string
          font_pair: string
          guest_password_hash: string | null
          guest_photos_open: boolean
          guest_posts_need_approval: boolean
          hero_image_url: string | null
          id: string
          location: string
          partner_one: string
          partner_two: string
          privacy: string
          published: boolean
          rsvp_deadline: string | null
          slug: string
          theme: string
          view_key: string
          wedding_date: string | null
        }
        ComputedFields: never
        Insert: {
          accent?: string
          budget_cents?: number | null
          created_at?: string
          created_by: string
          currency?: string
          font_pair?: string
          guest_password_hash?: string | null
          guest_photos_open?: boolean
          guest_posts_need_approval?: boolean
          hero_image_url?: string | null
          id?: string
          location?: string
          partner_one: string
          partner_two: string
          privacy?: string
          published?: boolean
          rsvp_deadline?: string | null
          slug: string
          theme?: string
          view_key?: string
          wedding_date?: string | null
        }
        Update: {
          accent?: string
          budget_cents?: number | null
          created_at?: string
          created_by?: string
          currency?: string
          font_pair?: string
          guest_password_hash?: string | null
          guest_photos_open?: boolean
          guest_posts_need_approval?: boolean
          hero_image_url?: string | null
          id?: string
          location?: string
          partner_one?: string
          partner_two?: string
          privacy?: string
          published?: boolean
          rsvp_deadline?: string | null
          slug?: string
          theme?: string
          view_key?: string
          wedding_date?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_wedding_invite: { Args: { _token: string }; Returns: string }
      add_guest_post: { Args: { post: Json; site: string }; Returns: string }
      admin_create_site: {
        Args: {
          first_partner: string
          owner_email: string
          publish_now: boolean
          second_partner: string
          site_date: string
          site_location: string
          site_slug: string
        }
        Returns: string
      }
      allow_guest_request: {
        Args: { action: string; client: string; site: string }
        Returns: boolean
      }
      cancel_registry_claim: {
        Args: { site: string; token: string }
        Returns: boolean
      }
      claim_registry_item: {
        Args: { giver: Json; item: string; site: string }
        Returns: string
      }
      count_site_view: {
        Args: { page_type: string; site_slug: string; view_key_input: string }
        Returns: undefined
      }
      create_wedding: {
        Args: {
          _location: string
          _partner_one: string
          _partner_two: string
          _slug: string
          _wedding_date: string
        }
        Returns: string
      }
      event_checkin_roster: {
        Args: { occasion: string; site: string }
        Returns: {
          arrival: string
          first_name: string
          guest_id: string
          household: string
          is_plus_one: boolean
          last_name: string
          reply: string
          revision: number
          table_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_contact: { Args: { entry: string }; Returns: undefined }
      is_wedding_member: { Args: { _wedding_id: string }; Returns: boolean }
      prepare_followup: { Args: { reminder: string }; Returns: string }
      prepare_household_messages: {
        Args: { draft: Json; recipients: string[]; site: string }
        Returns: string
      }
      save_event_invitations: {
        Args: { details: Json; invited: string[]; site: string }
        Returns: undefined
      }
      save_guest_households: {
        Args: { families: Json; site: string }
        Returns: undefined
      }
      save_household_reply: {
        Args: { invitation: string; payload: Json; site_id: string }
        Returns: undefined
      }
      save_registry_order: {
        Args: { ordered: string[]; site: string }
        Returns: undefined
      }
      save_site_design: {
        Args: { design: Json; pages: Json; site: string }
        Returns: undefined
      }
      select_vendor_quote: {
        Args: { p_quote: string; p_vendor: string; p_wedding: string }
        Returns: undefined
      }
      set_event_arrival: {
        Args: {
          arrived: boolean
          expected_revision: number
          guest: string
          occasion: string
          site: string
        }
        Returns: undefined
      }
      slug_available: { Args: { _slug: string }; Returns: boolean }
      submit_contact: {
        Args: { details: Json; site: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
