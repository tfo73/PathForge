export interface SkillGap {
  matched: string[];
  partial: string[];
  missing: string[];
}

export interface ResourceItem {
  title: string;
  type: string;
  url: string;
  is_free: boolean;
  provider: string;
  verified: boolean;
}

export interface CertificateItem {
  name: string;
  provider: string;
  cost_type: string;
  duration: string;
  url: string;
  reason: string;
}

export interface TargetCVSummary {
  headline: string;
  added_skills: string[];
  added_certificates: string[];
  cv_bullets: string[];
}

export interface DayCheckQuestion {
  level: "easy" | "medium" | "hard";
  question: string;
}

export interface DayCheckResultItem {
  answer: string;
  score: number;
  passed: boolean;
  feedback: string;
}

export interface RoadmapDay {
  day_number: number;
  topic: string;
  estimated_minutes: number;
  tasks: string[];
  resources: ResourceItem[];
  check_question: string;
  check_questions?: DayCheckQuestion[];
  check_results?: Record<string, DayCheckResultItem>;
  user_check_answer: string | null;
  check_feedback: string | null;
  is_completed: boolean;
}

export interface AgentTraceStep {
  tool: string;
  label: string;
  status: string;
  duration_ms: number;
  summary: string;
}

export interface GitHubRepoSummary {
  name: string;
  description: string;
  language: string;
  stars: number;
  url: string;
}

export interface GitHubProfileData {
  url: string;
  status: string;
  note: string;
  username: string;
  name: string;
  bio: string;
  public_repos: number;
  languages: string[];
  topics: string[];
  top_repos: GitHubRepoSummary[];
  compatibility_score?: number | null;
  compatibility_note?: string;
}

export interface LinkedInProfileData {
  url: string;
  status: string;
  note: string;
  slug: string;
  headline: string;
  summary: string;
  compatibility_score?: number | null;
  compatibility_note?: string;
}

export interface ProfileEnrichment {
  github?: GitHubProfileData | null;
  linkedin?: LinkedInProfileData | null;
}

export interface JobReadiness {
  has_job_description: boolean;
  readiness_score: number;
  readiness_level: string;
  matched_requirements: string[];
  missing_requirements: string[];
  summary: string;
}

export interface LatestInterviewSummary {
  id: string;
  status: "active" | "completed";
  final_score: number | null;
  current_turn: number;
  max_turns: number;
  created_at: string | null;
}

export interface PlanDetail {
  id: string;
  target_role: string;
  cv_text: string;
  jd_text: string;
  plan_mode: "short" | "long" | string;
  time_commitment: "1h" | "2h" | "weekend" | string;
  initial_match_score: number;
  current_match_score: number;
  completed_days: number;
  total_days: number;
  skill_gap: SkillGap;
  certificates: CertificateItem[];
  target_cv_summary: TargetCVSummary;
  agent_trace: AgentTraceStep[];
  github_url: string;
  linkedin_url: string;
  profile_enrichment: ProfileEnrichment;
  job_readiness: JobReadiness | null;
  roadmap_status: string;
  experience_level?: string;
  days: RoadmapDay[];
  latest_interview: LatestInterviewSummary | null;
  created_at: string | null;
}

export interface DemoData {
  id: string;
  label: string;
  target_role: string;
  jd_text: string;
  cv_text: string;
  plan_mode: "short" | "long";
  time_commitment: "1h" | "2h" | "weekend";
}

export interface HealthStatus {
  status: string;
  service: string;
  llm_provider: string;
  llm_model: string;
  llm_configured: boolean;
  catalog_skills_count: number;
  catalog_certificates_count: number;
}

export interface CompleteDayResult {
  plan_id: string;
  day_number: number;
  level?: "easy" | "medium" | "hard";
  passed: boolean;
  score: number;
  is_completed: boolean;
  check_feedback: string;
  check_results?: Record<string, DayCheckResultItem>;
  current_match_score: number;
  completed_days: number;
  total_days: number;
}

export interface InterviewMessage {
  role: "assistant" | "user";
  content: string;
  skill?: string | null;
  difficulty?: "basic" | "medium" | "advanced" | null;
  score?: number | null;
  feedback?: string | null;
  next_action?: string | null;
  turn?: number | null;
}

export interface SampleAnswerItem {
  question: string;
  skill: string;
  user_score: number;
  strong_answer: string;
}

export interface InterviewFinalReport {
  overall_score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  sample_answers: SampleAnswerItem[];
  recommended_next_steps: string[];
}

export interface InterviewState {
  id: string;
  plan_id: string;
  target_role: string;
  focus_skills: string[];
  status: "active" | "completed";
  current_difficulty: "basic" | "medium" | "advanced";
  current_turn: number;
  max_turns: number;
  messages: InterviewMessage[];
  final_score: number | null;
  final_report: InterviewFinalReport | null;
  created_at: string | null;
}

export interface InterviewTurnResult {
  interview: InterviewState;
  evaluation: {
    score: number;
    feedback: string;
    next_action: string;
    next_difficulty: "basic" | "medium" | "advanced";
    next_skill: string;
    next_question: string;
  };
}

export interface StreamProgressEvent {
  type: "step_start" | "step_done" | "complete" | "error";
  step?: number;
  tool?: string;
  label?: string;
  duration_ms?: number;
  summary?: string;
  plan_id?: string;
  target_role?: string;
  initial_match_score?: number;
  total_days?: number;
  status_code?: number;
  detail?: string;
}

export interface SavedPlanMeta {
  id: string;
  target_role: string;
  current_match_score: number;
  completed_days: number;
  total_days: number;
  updated_at: string;
}
