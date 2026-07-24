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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      google_connections: {
        Row: {
          connection_status: string
          created_at: string
          encrypted_access_token: string
          encrypted_refresh_token: string
          google_account_email: string
          google_subject: string | null
          id: string
          last_error: string | null
          last_verified_at: string | null
          scopes: string
          token_expires_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          connection_status?: string
          created_at?: string
          encrypted_access_token: string
          encrypted_refresh_token: string
          google_account_email: string
          google_subject?: string | null
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          scopes: string
          token_expires_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_status?: string
          created_at?: string
          encrypted_access_token?: string
          encrypted_refresh_token?: string
          google_account_email?: string
          google_subject?: string | null
          id?: string
          last_error?: string | null
          last_verified_at?: string | null
          scopes?: string
          token_expires_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gsc_daily_metrics: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          id: string
          impressions: number
          metric_date: string
          position: number
          search_console_property_id: string
          search_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date: string
          position?: number
          search_console_property_id: string
          search_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date?: string
          position?: number
          search_console_property_id?: string
          search_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_daily_metrics_property_owner_fkey"
            columns: ["search_console_property_id", "user_id"]
            isOneToOne: false
            referencedRelation: "search_console_properties"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      gsc_daily_metrics_staging: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          impressions: number
          metric_date: string
          position: number
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Insert: {
          clicks: number
          created_at?: string
          ctr: number
          impressions: number
          metric_date: string
          position: number
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          impressions?: number
          metric_date?: string
          position?: number
          search_console_property_id?: string
          search_type?: string
          sync_job_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_daily_metrics_staging_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gsc_daily_staging_job_owner_fkey"
            columns: ["sync_job_id", "user_id", "search_console_property_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id", "user_id", "search_console_property_id"]
          },
        ]
      }
      gsc_page_metrics: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          id: string
          impressions: number
          metric_date: string
          page: string
          position: number
          search_console_property_id: string
          search_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date: string
          page: string
          position?: number
          search_console_property_id: string
          search_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date?: string
          page?: string
          position?: number
          search_console_property_id?: string
          search_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_page_metrics_property_owner_fkey"
            columns: ["search_console_property_id", "user_id"]
            isOneToOne: false
            referencedRelation: "search_console_properties"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      gsc_page_metrics_staging: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          impressions: number
          metric_date: string
          page: string
          position: number
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Insert: {
          clicks: number
          created_at?: string
          ctr: number
          impressions: number
          metric_date: string
          page: string
          position: number
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          impressions?: number
          metric_date?: string
          page?: string
          position?: number
          search_console_property_id?: string
          search_type?: string
          sync_job_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_page_metrics_staging_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gsc_page_staging_job_owner_fkey"
            columns: ["sync_job_id", "user_id", "search_console_property_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id", "user_id", "search_console_property_id"]
          },
        ]
      }
      gsc_query_metrics: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          id: string
          impressions: number
          metric_date: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date: string
          position?: number
          query: string
          search_console_property_id: string
          search_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date?: string
          position?: number
          query?: string
          search_console_property_id?: string
          search_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_query_metrics_property_owner_fkey"
            columns: ["search_console_property_id", "user_id"]
            isOneToOne: false
            referencedRelation: "search_console_properties"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      gsc_query_metrics_staging: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          impressions: number
          metric_date: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Insert: {
          clicks: number
          created_at?: string
          ctr: number
          impressions: number
          metric_date: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          impressions?: number
          metric_date?: string
          position?: number
          query?: string
          search_console_property_id?: string
          search_type?: string
          sync_job_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_query_metrics_staging_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gsc_query_staging_job_owner_fkey"
            columns: ["sync_job_id", "user_id", "search_console_property_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id", "user_id", "search_console_property_id"]
          },
        ]
      }
      gsc_query_page_metrics: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          id: string
          impressions: number
          metric_date: string
          page: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date: string
          page: string
          position?: number
          query: string
          search_console_property_id: string
          search_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          id?: string
          impressions?: number
          metric_date?: string
          page?: string
          position?: number
          query?: string
          search_console_property_id?: string
          search_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_query_page_metrics_property_owner_fkey"
            columns: ["search_console_property_id", "user_id"]
            isOneToOne: false
            referencedRelation: "search_console_properties"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      gsc_query_page_metrics_staging: {
        Row: {
          clicks: number
          created_at: string
          ctr: number
          impressions: number
          metric_date: string
          page: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Insert: {
          clicks: number
          created_at?: string
          ctr: number
          impressions: number
          metric_date: string
          page: string
          position: number
          query: string
          search_console_property_id: string
          search_type: string
          sync_job_id: string
          user_id: string
        }
        Update: {
          clicks?: number
          created_at?: string
          ctr?: number
          impressions?: number
          metric_date?: string
          page?: string
          position?: number
          query?: string
          search_console_property_id?: string
          search_type?: string
          sync_job_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_query_page_metrics_staging_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gsc_query_page_staging_job_owner_fkey"
            columns: ["sync_job_id", "user_id", "search_console_property_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id", "user_id", "search_console_property_id"]
          },
        ]
      }
      gsc_sync_job_datasets: {
        Row: {
          completed_at: string | null
          dataset: string
          fetched_row_count: number
          last_error: string | null
          next_start_row: number
          pages_fetched: number
          staged_row_count: number
          started_at: string | null
          status: string
          sync_job_id: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          dataset: string
          fetched_row_count?: number
          last_error?: string | null
          next_start_row?: number
          pages_fetched?: number
          staged_row_count?: number
          started_at?: string | null
          status?: string
          sync_job_id: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          dataset?: string
          fetched_row_count?: number
          last_error?: string | null
          next_start_row?: number
          pages_fetched?: number
          staged_row_count?: number
          started_at?: string | null
          status?: string
          sync_job_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_sync_job_datasets_sync_job_id_fkey"
            columns: ["sync_job_id"]
            isOneToOne: false
            referencedRelation: "gsc_sync_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      gsc_sync_jobs: {
        Row: {
          actual_end_date: string | null
          actual_start_date: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          current_dataset: string | null
          current_stage: string
          current_start_row: number
          daily_rows: number
          error_code: string | null
          error_message: string | null
          failure_category: string | null
          google_connection_id: string
          heartbeat_at: string | null
          id: string
          lease_expires_at: string | null
          lease_owner: string | null
          max_attempts: number
          next_attempt_at: string
          page_rows: number
          pages_processed: number
          published_at: string | null
          query_page_rows: number
          query_rows: number
          requested_end_date: string
          requested_start_date: string
          retryable: boolean
          rows_processed: number
          search_console_property_id: string
          started_at: string | null
          status: string
          sync_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_end_date?: string | null
          actual_start_date?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          current_dataset?: string | null
          current_stage?: string
          current_start_row?: number
          daily_rows?: number
          error_code?: string | null
          error_message?: string | null
          failure_category?: string | null
          google_connection_id: string
          heartbeat_at?: string | null
          id?: string
          lease_expires_at?: string | null
          lease_owner?: string | null
          max_attempts?: number
          next_attempt_at?: string
          page_rows?: number
          pages_processed?: number
          published_at?: string | null
          query_page_rows?: number
          query_rows?: number
          requested_end_date: string
          requested_start_date: string
          retryable?: boolean
          rows_processed?: number
          search_console_property_id: string
          started_at?: string | null
          status?: string
          sync_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_end_date?: string | null
          actual_start_date?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          current_dataset?: string | null
          current_stage?: string
          current_start_row?: number
          daily_rows?: number
          error_code?: string | null
          error_message?: string | null
          failure_category?: string | null
          google_connection_id?: string
          heartbeat_at?: string | null
          id?: string
          lease_expires_at?: string | null
          lease_owner?: string | null
          max_attempts?: number
          next_attempt_at?: string
          page_rows?: number
          pages_processed?: number
          published_at?: string | null
          query_page_rows?: number
          query_rows?: number
          requested_end_date?: string
          requested_start_date?: string
          retryable?: boolean
          rows_processed?: number
          search_console_property_id?: string
          started_at?: string | null
          status?: string
          sync_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gsc_sync_jobs_connection_owner_fkey"
            columns: ["google_connection_id", "user_id"]
            isOneToOne: false
            referencedRelation: "google_connections"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "gsc_sync_jobs_property_owner_fkey"
            columns: ["search_console_property_id", "user_id"]
            isOneToOne: false
            referencedRelation: "search_console_properties"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      oauth_states: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          state: string
          user_id: string
        }
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          state: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          onboarding_completed: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          onboarding_completed?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          onboarding_completed?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      search_console_properties: {
        Row: {
          discovered_at: string
          google_connection_id: string
          id: string
          is_selected: boolean
          permission_level: string
          property_type: Database["public"]["Enums"]["property_type"]
          site_url: string
          updated_at: string
          user_id: string
        }
        Insert: {
          discovered_at?: string
          google_connection_id: string
          id?: string
          is_selected?: boolean
          permission_level: string
          property_type: Database["public"]["Enums"]["property_type"]
          site_url: string
          updated_at?: string
          user_id: string
        }
        Update: {
          discovered_at?: string
          google_connection_id?: string
          id?: string
          is_selected?: boolean
          permission_level?: string
          property_type?: Database["public"]["Enums"]["property_type"]
          site_url?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "search_console_properties_connection_owner_fkey"
            columns: ["google_connection_id", "user_id"]
            isOneToOne: false
            referencedRelation: "google_connections"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      begin_gsc_publication: {
        Args: { p_job_id: string; p_lease_owner: string }
        Returns: undefined
      }
      claim_gsc_sync_job: {
        Args: { p_lease_owner: string; p_lease_seconds: number }
        Returns: {
          actual_end_date: string | null
          actual_start_date: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          current_dataset: string | null
          current_stage: string
          current_start_row: number
          daily_rows: number
          error_code: string | null
          error_message: string | null
          failure_category: string | null
          google_connection_id: string
          heartbeat_at: string | null
          id: string
          lease_expires_at: string | null
          lease_owner: string | null
          max_attempts: number
          next_attempt_at: string
          page_rows: number
          pages_processed: number
          published_at: string | null
          query_page_rows: number
          query_rows: number
          requested_end_date: string
          requested_start_date: string
          retryable: boolean
          rows_processed: number
          search_console_property_id: string
          started_at: string | null
          status: string
          sync_type: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gsc_sync_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      disconnect_google_connection: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      fail_gsc_sync_job: {
        Args: {
          p_category: string
          p_job_id: string
          p_lease_owner: string
          p_message: string
        }
        Returns: undefined
      }
      gsc_page_report: {
        Args: {
          p_direction: string
          p_end_date: string
          p_page: number
          p_page_size: number
          p_property_id: string
          p_search: string
          p_sort: string
          p_start_date: string
          p_user_id: string
        }
        Returns: {
          clicks: number
          ctr: number
          impressions: number
          page: string
          position: number
          total_count: number
        }[]
      }
      gsc_query_report: {
        Args: {
          p_direction: string
          p_end_date: string
          p_page: number
          p_page_size: number
          p_property_id: string
          p_search: string
          p_sort: string
          p_start_date: string
          p_user_id: string
        }
        Returns: {
          clicks: number
          ctr: number
          impressions: number
          position: number
          query: string
          total_count: number
        }[]
      }
      gsc_worker_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          oldest_queued_age_seconds: number
          oldest_retry_age_seconds: number
          oldest_running_heartbeat_age_seconds: number
          queued_count: number
          retry_wait_count: number
          stale_count: number
        }[]
      }
      publish_gsc_sync: {
        Args: { p_job_id: string; p_lease_owner: string }
        Returns: {
          actual_end_date: string | null
          actual_start_date: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          current_dataset: string | null
          current_stage: string
          current_start_row: number
          daily_rows: number
          error_code: string | null
          error_message: string | null
          failure_category: string | null
          google_connection_id: string
          heartbeat_at: string | null
          id: string
          lease_expires_at: string | null
          lease_owner: string | null
          max_attempts: number
          next_attempt_at: string
          page_rows: number
          pages_processed: number
          published_at: string | null
          query_page_rows: number
          query_rows: number
          requested_end_date: string
          requested_start_date: string
          retryable: boolean
          rows_processed: number
          search_console_property_id: string
          started_at: string | null
          status: string
          sync_type: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "gsc_sync_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      queue_gsc_sync: {
        Args: {
          p_connection_id: string
          p_cooldown_seconds: number
          p_end_date: string
          p_max_attempts: number
          p_property_id: string
          p_start_date: string
          p_user_id: string
        }
        Returns: {
          cooldown_until: string
          job_id: string
          outcome: string
        }[]
      }
      renew_gsc_sync_lease: {
        Args: {
          p_job_id: string
          p_lease_owner: string
          p_lease_seconds: number
        }
        Returns: boolean
      }
      save_google_connection_and_reconcile_properties: {
        Args: {
          p_encrypted_access_token: string
          p_encrypted_refresh_token: string
          p_google_account_email: string
          p_google_subject: string
          p_properties: Json
          p_scopes: string
          p_token_expires_at: string
          p_user_id: string
        }
        Returns: string
      }
      schedule_gsc_sync_retry: {
        Args: {
          p_category: string
          p_job_id: string
          p_lease_owner: string
          p_message: string
          p_next_attempt_at: string
        }
        Returns: undefined
      }
      select_search_console_property: {
        Args: { p_property_id: string; p_user_id: string }
        Returns: undefined
      }
      stage_gsc_dataset_page: {
        Args: {
          p_complete: boolean
          p_dataset: string
          p_job_id: string
          p_lease_owner: string
          p_next_start_row: number
          p_rows: Json
        }
        Returns: undefined
      }
      yield_gsc_sync_job: {
        Args: { p_job_id: string; p_lease_owner: string }
        Returns: undefined
      }
    }
    Enums: {
      property_type: "domain" | "url_prefix"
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
      property_type: ["domain", "url_prefix"],
    },
  },
} as const
