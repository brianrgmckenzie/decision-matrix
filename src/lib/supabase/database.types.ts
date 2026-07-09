// Hand-written to match supabase/migrations/0001_init.sql.
// Once the project is linked, regenerate with:
//   supabase gen types typescript --linked > src/lib/supabase/database.types.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      decisions: {
        Row: {
          id: string;
          facilitator_id: string;
          impact_statement: string;
          default_split: number;
          floors_on: boolean;
          sustainability_floor: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          facilitator_id: string;
          impact_statement?: string;
          default_split?: number;
          floors_on?: boolean;
          sustainability_floor?: number;
        };
        Update: Partial<Database["public"]["Tables"]["decisions"]["Insert"]>;
        Relationships: [];
      };
      criteria: {
        Row: {
          id: string;
          decision_id: string;
          category: "impact" | "sustainability";
          name: string;
          lo_anchor: string;
          hi_anchor: string;
          weight: number;
          mode: "group" | "facilitator";
          facilitator_value: number | null;
          inverted: boolean;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          decision_id: string;
          category: "impact" | "sustainability";
          name?: string;
          lo_anchor?: string;
          hi_anchor?: string;
          weight?: number;
          mode?: "group" | "facilitator";
          facilitator_value?: number | null;
          inverted?: boolean;
          position?: number;
        };
        Update: Partial<Database["public"]["Tables"]["criteria"]["Insert"]>;
        Relationships: [];
      };
      options: {
        Row: {
          id: string;
          decision_id: string;
          name: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          decision_id: string;
          name?: string;
          position?: number;
        };
        Update: Partial<Database["public"]["Tables"]["options"]["Insert"]>;
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          decision_id: string;
          join_code: string;
          status: "open" | "revealed" | "closed";
          created_at: string;
          revealed_at: string | null;
          closed_at: string | null;
        };
        Insert: {
          id?: string;
          decision_id: string;
          join_code: string;
          status?: "open" | "revealed" | "closed";
        };
        Update: Partial<Database["public"]["Tables"]["sessions"]["Insert"]>;
        Relationships: [];
      };
      participants: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          display_name: string;
          option_order: string[];
          submitted_at: string | null;
          last_seen_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          display_name?: string;
          option_order?: string[];
        };
        Update: Partial<Database["public"]["Tables"]["participants"]["Insert"]>;
        Relationships: [];
      };
      scores: {
        Row: {
          id: string;
          participant_id: string;
          criterion_id: string;
          option_id: string;
          value: number | null;
          unsure: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          participant_id: string;
          criterion_id: string;
          option_id: string;
          value?: number | null;
          unsure?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["scores"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      start_session: {
        Args: { p_decision_id: string };
        Returns: { id: string; join_code: string }[];
      };
      resolve_join_code: {
        Args: { p_join_code: string };
        Returns: { session_id: string; decision_id: string; status: string }[];
      };
      join_session: {
        Args: { p_join_code: string; p_display_name: string };
        Returns: { participant_id: string; session_id: string; decision_id: string }[];
      };
      submit_scores: {
        Args: { p_participant_id: string };
        Returns: undefined;
      };
      get_session_progress: {
        Args: { p_session_id: string };
        Returns: Json;
      };
      reveal_session: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
      get_decision_results: {
        Args: { p_session_id: string };
        Returns: {
          option_id: string;
          name: string;
          impact_mean: number;
          sustain_mean: number;
          alignment: number;
          below_floor: boolean;
          participant_count: number;
        }[];
      };
    };
    Enums: Record<string, never>;
  };
}
