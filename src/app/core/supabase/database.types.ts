export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      pronunciation_audio: {
        Row: {
          cache_key: string;
          characters: number;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          model_id: string;
          provider_cost: number | null;
          status: string;
          storage_path: string;
          text: string;
          voice_id: string;
        };
        ComputedFields: never;
        Insert: {
          cache_key: string;
          characters: number;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          model_id: string;
          provider_cost?: number | null;
          status?: string;
          storage_path: string;
          text: string;
          voice_id: string;
        };
        Update: {
          cache_key?: string;
          characters?: number;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          model_id?: string;
          provider_cost?: number | null;
          status?: string;
          storage_path?: string;
          text?: string;
          voice_id?: string;
        };
        Relationships: [];
      };
      review_events: {
        Row: {
          client_attempt_id: string | null;
          direction: string;
          grade: string | null;
          id: string;
          item_id: string;
          knew: boolean;
          mode: string;
          owner_id: string;
          question_type: string | null;
          reviewed_at: string;
          source: string;
          status_after: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_attempt_id?: string | null;
          direction: string;
          grade?: string | null;
          id?: string;
          item_id: string;
          knew: boolean;
          mode: string;
          owner_id?: string;
          question_type?: string | null;
          reviewed_at?: string;
          source: string;
          status_after?: string | null;
        };
        Update: {
          client_attempt_id?: string | null;
          direction?: string;
          grade?: string | null;
          id?: string;
          item_id?: string;
          knew?: boolean;
          mode?: string;
          owner_id?: string;
          question_type?: string | null;
          reviewed_at?: string;
          source?: string;
          status_after?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'review_events_item_id_owner_id_fkey';
            columns: ['item_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'vocabulary_items';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
      review_states: {
        Row: {
          attempts: number;
          box: number;
          created_at: string;
          difficulty: number;
          due_at: string;
          en_es_attempts: number;
          en_es_failures: number;
          es_en_attempts: number;
          es_en_failures: number;
          failures: number;
          hard_count: number;
          interval_minutes: number;
          item_id: string;
          lapses: number;
          last_reviewed_at: string;
          learned_at: string | null;
          mastery: number;
          owner_id: string;
          provisional_at: string | null;
          recent: string;
          retention_points: number;
          status: string;
          streak: number;
          streak_points: number;
          streak_started_at: string | null;
          successes: number;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          box: number;
          created_at?: string;
          difficulty?: number;
          due_at: string;
          en_es_attempts?: number;
          en_es_failures?: number;
          es_en_attempts?: number;
          es_en_failures?: number;
          failures?: number;
          hard_count?: number;
          interval_minutes?: number;
          item_id: string;
          lapses?: number;
          last_reviewed_at: string;
          learned_at?: string | null;
          mastery?: number;
          owner_id?: string;
          provisional_at?: string | null;
          recent?: string;
          retention_points?: number;
          status?: string;
          streak?: number;
          streak_points?: number;
          streak_started_at?: string | null;
          successes?: number;
          updated_at?: string;
          version?: number;
        };
        Update: {
          attempts?: number;
          box?: number;
          created_at?: string;
          difficulty?: number;
          due_at?: string;
          en_es_attempts?: number;
          en_es_failures?: number;
          es_en_attempts?: number;
          es_en_failures?: number;
          failures?: number;
          hard_count?: number;
          interval_minutes?: number;
          item_id?: string;
          lapses?: number;
          last_reviewed_at?: string;
          learned_at?: string | null;
          mastery?: number;
          owner_id?: string;
          provisional_at?: string | null;
          recent?: string;
          retention_points?: number;
          status?: string;
          streak?: number;
          streak_points?: number;
          streak_started_at?: string | null;
          successes?: number;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'review_states_item_id_owner_id_fkey';
            columns: ['item_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'vocabulary_items';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
      song_cloze_scores: {
        Row: {
          attempts: number;
          best_points: number;
          best_stars: number;
          created_at: string;
          last_played_at: string;
          level: number;
          max_points: number;
          owner_id: string;
          song_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          best_points?: number;
          best_stars?: number;
          created_at?: string;
          last_played_at?: string;
          level: number;
          max_points?: number;
          owner_id?: string;
          song_id: string;
        };
        Update: {
          attempts?: number;
          best_points?: number;
          best_stars?: number;
          created_at?: string;
          last_played_at?: string;
          level?: number;
          max_points?: number;
          owner_id?: string;
          song_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'song_cloze_scores_song_id_fkey';
            columns: ['song_id'];
            isOneToOne: false;
            referencedRelation: 'songs';
            referencedColumns: ['id'];
          },
        ];
      };
      songs: {
        Row: {
          album: string | null;
          artist: string;
          cover_url: string | null;
          created_at: string;
          duration_ms: number | null;
          id: string;
          language: string | null;
          lines: NonNullable<Json>;
          lrclib_id: number | null;
          lyrics_source: string;
          sync_level: string;
          title: string;
          updated_at: string;
          video_candidates: NonNullable<Json>;
          video_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          album?: string | null;
          artist: string;
          cover_url?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          id?: string;
          language?: string | null;
          lines: NonNullable<Json>;
          lrclib_id?: number | null;
          lyrics_source: string;
          sync_level: string;
          title: string;
          updated_at?: string;
          video_candidates?: NonNullable<Json>;
          video_id?: string | null;
        };
        Update: {
          album?: string | null;
          artist?: string;
          cover_url?: string | null;
          created_at?: string;
          duration_ms?: number | null;
          id?: string;
          language?: string | null;
          lines?: NonNullable<Json>;
          lrclib_id?: number | null;
          lyrics_source?: string;
          sync_level?: string;
          title?: string;
          updated_at?: string;
          video_candidates?: NonNullable<Json>;
          video_id?: string | null;
        };
        Relationships: [];
      };
      stories: {
        Row: {
          best_stars: number | null;
          created_at: string;
          genre: string;
          hero: string | null;
          id: string;
          level: string;
          owner_id: string;
          story: NonNullable<Json>;
          twist: boolean;
          words: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          best_stars?: number | null;
          created_at?: string;
          genre: string;
          hero?: string | null;
          id?: string;
          level: string;
          owner_id?: string;
          story: NonNullable<Json>;
          twist?: boolean;
          words: NonNullable<Json>;
        };
        Update: {
          best_stars?: number | null;
          created_at?: string;
          genre?: string;
          hero?: string | null;
          id?: string;
          level?: string;
          owner_id?: string;
          story?: NonNullable<Json>;
          twist?: boolean;
          words?: NonNullable<Json>;
        };
        Relationships: [];
      };
      study_sets: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          owner_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          owner_id?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          owner_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          created_at: string;
          daily_goal: number | null;
          daily_new: number;
          focus_set_id: string | null;
          focus_until: string | null;
          game_records: NonNullable<Json>;
          last_set_id: string | null;
          new_words_order: string;
          owner_id: string;
          plan_date: string | null;
          plan_item_ids: string[];
          plan_label: string | null;
          theme: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_goal?: number | null;
          daily_new?: number;
          focus_set_id?: string | null;
          focus_until?: string | null;
          game_records?: NonNullable<Json>;
          last_set_id?: string | null;
          new_words_order?: string;
          owner_id?: string;
          plan_date?: string | null;
          plan_item_ids?: string[];
          plan_label?: string | null;
          theme?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          daily_goal?: number | null;
          daily_new?: number;
          focus_set_id?: string | null;
          focus_until?: string | null;
          game_records?: NonNullable<Json>;
          last_set_id?: string | null;
          new_words_order?: string;
          owner_id?: string;
          plan_date?: string | null;
          plan_item_ids?: string[];
          plan_label?: string | null;
          theme?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_settings_focus_set_id_owner_id_fkey';
            columns: ['focus_set_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'study_sets';
            referencedColumns: ['id', 'owner_id'];
          },
          {
            foreignKeyName: 'user_settings_last_set_id_owner_id_fkey';
            columns: ['last_set_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'study_sets';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
      user_songs: {
        Row: {
          created_at: string;
          last_played_at: string;
          offset_ms: number;
          owner_id: string;
          plays: number;
          song_id: string;
          video_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          last_played_at?: string;
          offset_ms?: number;
          owner_id?: string;
          plays?: number;
          song_id: string;
          video_id?: string | null;
        };
        Update: {
          created_at?: string;
          last_played_at?: string;
          offset_ms?: number;
          owner_id?: string;
          plays?: number;
          song_id?: string;
          video_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'user_songs_song_id_fkey';
            columns: ['song_id'];
            isOneToOne: false;
            referencedRelation: 'songs';
            referencedColumns: ['id'];
          },
        ];
      };
      vocabulary_items: {
        Row: {
          created_at: string;
          example: string | null;
          id: string;
          inbox_decided_at: string | null;
          inbox_decision: string | null;
          notes: string | null;
          owner_id: string;
          pronunciation_es: string | null;
          set_id: string;
          term: string;
          translation: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          example?: string | null;
          id?: string;
          inbox_decided_at?: string | null;
          inbox_decision?: string | null;
          notes?: string | null;
          owner_id?: string;
          pronunciation_es?: string | null;
          set_id: string;
          term: string;
          translation: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          example?: string | null;
          id?: string;
          inbox_decided_at?: string | null;
          inbox_decision?: string | null;
          notes?: string | null;
          owner_id?: string;
          pronunciation_es?: string | null;
          set_id?: string;
          term?: string;
          translation?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vocabulary_items_set_id_owner_id_fkey';
            columns: ['set_id', 'owner_id'];
            isOneToOne: false;
            referencedRelation: 'study_sets';
            referencedColumns: ['id', 'owner_id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_pronunciation_audio: {
        Args: {
          p_cache_key: string;
          p_daily_limit: number;
          p_model_id: string;
          p_monthly_char_limit: number;
          p_storage_path: string;
          p_text: string;
          p_user_id: string;
          p_voice_id: string;
        };
        Returns: string;
      };
      get_learning_overview: {
        Args: { p_time_zone: string };
        Returns: {
          correct_answers: number;
          difficult_items: number;
          due_now: number;
          due_today: number;
          due_tomorrow: number;
          due_week: number;
          hard_answers: number;
          learned_items: number;
          learned_today: number;
          learning_items: number;
          mastered_today: number;
          new_items: number;
          next_due_at: string;
          provisional_items: number;
          total_answers: number;
          total_items: number;
        }[];
      };
      get_review_queue: {
        Args: { p_new_limit?: number };
        Returns: {
          box: number;
          due_at: string;
          example: string;
          item_id: string;
          set_id: string;
          set_name: string;
          term: string;
          translation: string;
        }[];
      };
      get_study_days: {
        Args: { p_time_zone: string };
        Returns: {
          study_day: string;
        }[];
      };
      get_study_queue: {
        Args: { p_mode: string; p_new_limit?: number };
        Returns: {
          example: string;
          item_id: string;
          pronunciation: string;
          set_id: string;
          set_name: string;
          state: Json;
          term: string;
          translation: string;
        }[];
      };
      get_weekly_progress: {
        Args: { p_time_zone: string; p_weeks?: number };
        Returns: {
          answers: number;
          correct: number;
          learned: number;
          mastered: number;
          week_start: string;
        }[];
      };
      record_learning_attempt: {
        Args: {
          p_attempt_id: string;
          p_direction: string;
          p_expected_version: number;
          p_grade: string;
          p_item_id: string;
          p_mode: string;
          p_question_type: string;
          p_source: string;
          p_state: Json;
        };
        Returns: string;
      };
      record_srs_review: {
        Args: {
          p_box: number;
          p_direction: string;
          p_due_at: string;
          p_item_id: string;
          p_knew: boolean;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
