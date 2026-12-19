"""Pydantic schemas for PathForge API requests, responses, and agent outputs."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


# ---------- Shared Domain Models ----------


class SkillGap(BaseModel):
    matched: list[str] = Field(default_factory=list)
    partial: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)


class ResourceItem(BaseModel):
    title: str
    type: str = "Dokümantasyon"  # Kurs | Dokümantasyon | Rehber | Pratik
    url: str
    is_free: bool = True
    provider: str = ""
    verified: bool = True


class CertificateItem(BaseModel):
    name: str
    provider: str
    cost_type: str  # Ücretsiz | Ücretli / Sınavlı | Öğrenci İndirimli
    duration: str
    url: str
    reason: str = ""


class TargetCVSummary(BaseModel):
    headline: str = ""
    added_skills: list[str] = Field(default_factory=list)
    added_certificates: list[str] = Field(default_factory=list)
    cv_bullets: list[str] = Field(default_factory=list)


class DayCheckQuestion(BaseModel):
    level: Literal["easy", "medium", "hard"]
    question: str


class DayCheckResultItem(BaseModel):
    answer: str
    score: int
    passed: bool
    feedback: str


class RoadmapDay(BaseModel):
    day_number: int
    topic: str
    estimated_minutes: int = 60
    tasks: list[str] = Field(default_factory=list)
    resources: list[ResourceItem] = Field(default_factory=list)
    check_question: str
    check_questions: list[DayCheckQuestion] = Field(default_factory=list)
    check_results: dict[str, DayCheckResultItem] = Field(default_factory=dict)
    user_check_answer: str | None = None
    check_feedback: str | None = None
    is_completed: bool = False


class AgentTraceStep(BaseModel):
    tool: str
    label: str
    status: str = "completed"
    duration_ms: int = 0
    summary: str = ""


class GitHubRepoSummary(BaseModel):
    name: str
    description: str = ""
    language: str = ""
    stars: int = 0
    url: str = ""


class GitHubProfileData(BaseModel):
    url: str = ""
    status: str = ""  # fetched | not_found | rate_limited | invalid | error
    note: str = ""
    username: str = ""
    name: str = ""
    bio: str = ""
    public_repos: int = 0
    languages: list[str] = Field(default_factory=list)
    topics: list[str] = Field(default_factory=list)
    top_repos: list[GitHubRepoSummary] = Field(default_factory=list)
    compatibility_score: int | None = None
    compatibility_note: str = ""


class LinkedInProfileData(BaseModel):
    url: str = ""
    status: str = ""  # fetched | restricted | invalid
    note: str = ""
    slug: str = ""
    headline: str = ""
    summary: str = ""
    compatibility_score: int | None = None
    compatibility_note: str = ""


class ProfileEnrichment(BaseModel):
    github: GitHubProfileData | None = None
    linkedin: LinkedInProfileData | None = None


class JobReadiness(BaseModel):
    has_job_description: bool = False
    readiness_score: int = 0
    readiness_level: str = ""
    matched_requirements: list[str] = Field(default_factory=list)
    missing_requirements: list[str] = Field(default_factory=list)
    summary: str = ""


# ---------- API Requests & Responses ----------


class HealthResponse(BaseModel):
    status: str
    service: str
    llm_provider: str
    llm_model: str
    llm_configured: bool
    catalog_skills_count: int
    catalog_certificates_count: int


class DemoDataResponse(BaseModel):
    id: str = "backend-student"
    label: str = "Junior Backend Developer (Python)"
    target_role: str
    jd_text: str
    cv_text: str
    plan_mode: Literal["short", "long"] = "short"
    time_commitment: Literal["1h", "2h", "weekend"] = "2h"


class DemoProfilesResponse(BaseModel):
    profiles: list[DemoDataResponse]


class GeneratePlanResponse(BaseModel):
    plan_id: str
    target_role: str
    initial_match_score: int
    total_days: int
    agent_trace: list[AgentTraceStep] = Field(default_factory=list)


class LatestInterviewSummary(BaseModel):
    id: str
    status: str
    final_score: int | None = None
    current_turn: int
    max_turns: int
    created_at: str | None = None


class PlanDetailResponse(BaseModel):
    id: str
    target_role: str
    cv_text: str
    jd_text: str = ""
    plan_mode: str
    time_commitment: str
    initial_match_score: int
    current_match_score: int
    completed_days: int
    total_days: int
    skill_gap: SkillGap
    certificates: list[CertificateItem] = Field(default_factory=list)
    target_cv_summary: TargetCVSummary
    agent_trace: list[AgentTraceStep] = Field(default_factory=list)
    github_url: str = ""
    linkedin_url: str = ""
    profile_enrichment: ProfileEnrichment = Field(default_factory=ProfileEnrichment)
    job_readiness: JobReadiness | None = None
    roadmap_status: str = "ready"
    experience_level: str = "junior"
    days: list[RoadmapDay] = Field(default_factory=list)
    latest_interview: LatestInterviewSummary | None = None
    created_at: str | None = None


class CompleteDayRequest(BaseModel):
    answer: str = Field(..., min_length=3, max_length=4000)
    level: Literal["easy", "medium", "hard"] = "medium"


class CompleteDayResponse(BaseModel):
    plan_id: str
    day_number: int
    level: Literal["easy", "medium", "hard"] = "medium"
    passed: bool
    score: int
    is_completed: bool
    check_feedback: str
    check_results: dict[str, DayCheckResultItem] = Field(default_factory=dict)
    current_match_score: int
    completed_days: int
    total_days: int


class InterviewMessage(BaseModel):
    role: Literal["assistant", "user"]
    content: str
    skill: str | None = None
    difficulty: Literal["basic", "medium", "advanced"] | None = None
    score: int | None = None
    feedback: str | None = None
    next_action: str | None = None
    turn: int | None = None


class SampleAnswerItem(BaseModel):
    question: str
    skill: str
    user_score: int
    strong_answer: str


class InterviewFinalReport(BaseModel):
    overall_score: int
    summary: str
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    sample_answers: list[SampleAnswerItem] = Field(default_factory=list)
    recommended_next_steps: list[str] = Field(default_factory=list)


class InterviewResponse(BaseModel):
    id: str
    plan_id: str
    target_role: str = ""
    focus_skills: list[str] = Field(default_factory=list)
    status: Literal["active", "completed"]
    current_difficulty: Literal["basic", "medium", "advanced"]
    current_turn: int
    max_turns: int
    messages: list[InterviewMessage] = Field(default_factory=list)
    final_score: int | None = None
    final_report: InterviewFinalReport | None = None
    created_at: str | None = None


class InterviewTurnRequest(BaseModel):
    answer: str = Field(..., min_length=2, max_length=5000)


class InterviewTurnResponse(BaseModel):
    interview: InterviewResponse
    evaluation: dict[str, Any]


class PolishTextRequest(BaseModel):
    field: Literal["cv", "target_role", "jd"]
    text: str = Field(..., min_length=2, max_length=15000)


class MissingInfoQuestion(BaseModel):
    field: str
    question: str
    placeholder: str = ""


class PolishTextResponse(BaseModel):
    field: Literal["cv", "target_role", "jd"]
    polished_text: str
    summary: str
    missing_questions: list[MissingInfoQuestion] = Field(default_factory=list)
    role_suggestions: list[str] = Field(default_factory=list)
    suggested_skills: list[str] = Field(default_factory=list)


class RealtimeSessionRequest(BaseModel):
    plan_id: str = Field(..., min_length=1, max_length=64)
    target_role: str = Field(..., min_length=1, max_length=160)
    missing_skills: list[str] = Field(default_factory=list, max_length=20)
    cv_summary: str = Field(default="", max_length=3000)


class RealtimeTranscriptEntry(BaseModel):
    role: Literal["assistant", "user"]
    text: str = Field(..., max_length=2500)


class RealtimeFinishRequest(BaseModel):
    plan_id: str = Field(..., min_length=1, max_length=64)
    transcript: list[RealtimeTranscriptEntry] = Field(default_factory=list, max_length=40)

