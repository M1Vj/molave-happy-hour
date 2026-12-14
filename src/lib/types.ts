export type OccupantRole = "freshman" | "bigbrod";
export type VoterEligibility = "all" | "non_freshman" | "freshman";
export type NomineePool = "all" | "freshman" | "bigbrod";

export interface SurveySettings {
  id: number;
  run_id: string;
  title: string;
  semester_label: string;
  welcome_message: string;
  disclaimer: string;
  is_open: boolean;
  allow_multiple_submissions: boolean;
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
  votes: number;
  percentage: number | null;
}

export interface CategoryResult {
  category: Category;
  total_votes: number;
  eligible_nominee_count: number;
  top_three: NomineeTally[];
  breakdown: NomineeTally[]; // Positive-vote nominees in ranked order
  all_nominees: NomineeTally[]; // Positive-vote + eligible zero-vote nominees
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
