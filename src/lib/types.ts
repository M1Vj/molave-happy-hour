export type OccupantRole = "freshman" | "bigbrod";
export type VoterEligibility = "all" | "non_freshman" | "freshman";
export type NomineePool = "all" | "freshman" | "bigbrod";
export type ScoringMode = "weighted_2_1" | "first_choice_only";

export interface SurveySettings {
  id: number;
  run_id: string;
  title: string;
  semester_label: string;
  welcome_message: string;
  disclaimer: string;
  is_open: boolean;
  allow_multiple_submissions: boolean;
  enable_second_choice: boolean;
  rooms: string[];
  updated_at: string;
}

export interface Occupant {
  id: string;
  full_name: string;
  nickname: string | null;
  room_no: string;
  role: OccupantRole;
  photo_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  title: string;
  description: string;
  sort_order: number;
  voter_eligibility: VoterEligibility;
  nominee_pool: NomineePool;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PublicSurveyData {
  settings: SurveySettings;
  categories: Category[];
  occupants: Occupant[];
}

export interface NomineeTally {
  rank: number | null;
  tied: boolean;
  occupant_id: string;
  full_name: string;
  nickname: string | null;
  room_no: string;
  role: OccupantRole;
  photo_url: string | null;
  is_active: boolean;
  votes: number; // Effective score: weighted points (2*first + 1*second) when enabled, or 1st-choice votes when normalized
  first_choice_votes: number;
  second_choice_votes: number;
  percentage: number | null;
}

export interface CategoryResult {
  category: Category;
  total_votes: number; // Total effective points (weighted) or total 1st-choice votes (normalized)
  ballot_count: number; // Number of ballots with a 1st choice in this category
  eligible_nominee_count: number;
  top_three: NomineeTally[];
  breakdown: NomineeTally[]; // Positive-score nominees in ranked order
  all_nominees: NomineeTally[]; // Positive-score + eligible zero-score nominees
}

export interface RoomParticipation {
  room_no: string;
  submissions: number;
  percentage: number;
}

export interface RoleParticipation {
  role: OccupantRole;
  label: string;
  submissions: number;
  percentage: number;
}

export interface AdminResultsPayload {
  generated_at: string;
  scoring_mode: ScoringMode;
  settings: SurveySettings;
  summary: {
    total_submissions: number;
    total_votes_cast: number;
    rooms_reporting: number;
    total_rooms: number;
    active_categories: number;
    active_occupants: number;
    occupants_with_photos: number;
    avg_completion_rate: number;
    last_submission_at: string | null;
  };
  participation_by_room: RoomParticipation[];
  participation_by_role: RoleParticipation[];
  categories: CategoryResult[];
}
