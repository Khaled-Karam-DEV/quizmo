export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type RoomStatus =
  | "lobby"
  | "question"
  | "reveal"
  | "leaderboard"
  | "podium"
  | "ended";

export type ChoiceTuple = string[];

export interface Database {
  public: {
    Tables: {
      quizzes: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          is_demo: boolean;
          owner_id?: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          is_demo?: boolean;
          owner_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          is_demo?: boolean;
          owner_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          quiz_id: string;
          order_index: number;
          prompt: string;
          choices: ChoiceTuple;
          correct_index: number;
          timer_sec: number;
          points_multiplier: number;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          order_index: number;
          prompt: string;
          choices: ChoiceTuple;
          correct_index: number;
          timer_sec?: number;
          points_multiplier?: number;
        };
        Update: {
          id?: string;
          quiz_id?: string;
          order_index?: number;
          prompt?: string;
          choices?: ChoiceTuple;
          correct_index?: number;
          timer_sec?: number;
          points_multiplier?: number;
        };
        Relationships: [
          {
            foreignKeyName: "questions_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      rooms: {
        Row: {
          id: string;
          quiz_id: string;
          pin: string;
          status: RoomStatus;
          current_question_index: number;
          question_started_at: string | null;
          is_demo: boolean;
          is_locked: boolean;
          team_mode: boolean;
          host_id?: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          pin: string;
          status?: RoomStatus;
          current_question_index?: number;
          question_started_at?: string | null;
          is_demo?: boolean;
          is_locked?: boolean;
          team_mode?: boolean;
          host_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          quiz_id?: string;
          pin?: string;
          status?: RoomStatus;
          current_question_index?: number;
          question_started_at?: string | null;
          is_demo?: boolean;
          is_locked?: boolean;
          team_mode?: boolean;
          host_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rooms_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      players: {
        Row: {
          id: string;
          room_id: string;
          nickname: string;
          score: number;
          streak: number;
          is_bot: boolean;
          avatar: string;
          team: string | null;
          user_id?: string | null;
          joined_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          nickname: string;
          score?: number;
          streak?: number;
          is_bot?: boolean;
          avatar?: string;
          team?: string | null;
          user_id?: string | null;
          joined_at?: string;
        };
        Update: {
          id?: string;
          room_id?: string;
          nickname?: string;
          score?: number;
          streak?: number;
          is_bot?: boolean;
          avatar?: string;
          team?: string | null;
          user_id?: string | null;
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "players_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      answers: {
        Row: {
          id: string;
          room_id: string;
          question_id: string;
          player_id: string;
          choice_index: number;
          elapsed_ms: number;
          points_awarded: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          question_id: string;
          player_id: string;
          choice_index: number;
          elapsed_ms: number;
          points_awarded?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          room_id?: string;
          question_id?: string;
          player_id?: string;
          choice_index?: number;
          elapsed_ms?: number;
          points_awarded?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "answers_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_generation_logs: {
        Row: {
          id: string;
          client_hash: string;
          topic: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_hash: string;
          topic: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          client_hash?: string;
          topic?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      list_quizzes_with_counts: {
        Args: Record<PropertyKey, never>;
        Returns: Array<{
          id: string;
          title: string;
          description: string | null;
          is_demo: boolean;
          created_at: string;
          question_count: number;
        }>;
      };
      get_room_bundle_by_pin: {
        Args: { p_pin: string };
        Returns: Json;
      };
      submit_answer: {
        Args: {
          p_room_id: string;
          p_question_id: string;
          p_player_id: string;
          p_choice_index: number;
        };
        Returns: Json;
      };
      submit_bot_answer: {
        Args: {
          p_room_id: string;
          p_question_id: string;
          p_bot_player_id: string;
          p_accuracy: number;
        };
        Returns: Json;
      };
      reveal_question_and_score: {
        Args: {
          p_room_id: string;
          p_question_id: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Quiz = Database["public"]["Tables"]["quizzes"]["Row"];
export type Question = Database["public"]["Tables"]["questions"]["Row"];
export type RoomQuestion = Omit<Question, "correct_index"> & {
  correct_index: number | null;
};
export type Room = Database["public"]["Tables"]["rooms"]["Row"];
export type Player = Database["public"]["Tables"]["players"]["Row"];
export type Answer = Database["public"]["Tables"]["answers"]["Row"];
